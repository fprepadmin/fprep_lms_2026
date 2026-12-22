import { NextResponse } from 'next/server';
import { supabaseAdmin, verifySessionToken, JWT_SECRET } from '@/lib/supabase';
import jwt from 'jsonwebtoken';
import { cookies } from 'next/headers';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const ROLE_PRIORITY: Record<string, number> = {
  admin: 4,
  head_of_department: 3,
  teacher: 2,
  student: 1,
};

function isHttpsRequest(request?: Request): boolean {
  if (!request) return process.env.NODE_ENV === 'production';
  const proto = request.headers.get('x-forwarded-proto');
  if (proto) return proto.split(',')[0].trim() === 'https';
  return request.url.startsWith('https://');
}

function signSessionToken(payload: { sub: string; email: string; role: string }) {
  return jwt.sign(
    {
      aud: 'authenticated',
      exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 7,
      sub: payload.sub,
      email: payload.email,
      role: payload.role,
      iss: 'supabase',
    },
    JWT_SECRET
  );
}

/**
 * Tra cứu profile không phân biệt hoa/thường theo email:
 * 1. Luôn ưu tiên tuyệt đối bản ghi khớp CHÍNH XÁC email đang đăng nhập (tránh bị ghi đè vai trò giữa @fe.edu.vn và @fpt.edu.vn khi một người dùng có 2 tài khoản riêng biệt như Admin vs Giáo viên).
 * 2. Chỉ khi email chính xác chưa có trong DB mới tra cứu sang tên miền alias (@fe.edu.vn <-> @fpt.edu.vn).
 */
async function findProfileByEmail(cleanEmail: string) {
  if (!supabaseAdmin) return null;

  // Bước 1: Tìm chính xác email đang đăng nhập
  const { data: exactRows } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .ilike('email', cleanEmail);

  if (exactRows && exactRows.length > 0) {
    if (exactRows.length === 1) return exactRows[0];
    return [...exactRows].sort(
      (a, b) => (ROLE_PRIORITY[b.role] || 0) - (ROLE_PRIORITY[a.role] || 0)
    )[0];
  }

  // Bước 2: Chỉ fallback sang tên miền alias FPT nếu email chính xác chưa tồn tại
  const [localPart, domain] = cleanEmail.split('@');
  let aliasEmail: string | null = null;
  if (localPart && domain === 'fe.edu.vn') {
    aliasEmail = `${localPart}@fpt.edu.vn`;
  } else if (localPart && domain === 'fpt.edu.vn') {
    aliasEmail = `${localPart}@fe.edu.vn`;
  }

  if (aliasEmail) {
    const { data: aliasRows } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .ilike('email', aliasEmail);

    if (aliasRows && aliasRows.length > 0) {
      if (aliasRows.length === 1) return aliasRows[0];
      return [...aliasRows].sort(
        (a, b) => (ROLE_PRIORITY[b.role] || 0) - (ROLE_PRIORITY[a.role] || 0)
      )[0];
    }
  }

  return null;
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { idToken } = body;

    if (!idToken) {
      return NextResponse.json({ error: 'Thiếu Google Auth idToken' }, { status: 400 });
    }

    let decodedToken: any;
    try {
      const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'fprep-fschool';

      const jwtDecoded = jwt.decode(idToken, { complete: true }) as any;
      if (!jwtDecoded || !jwtDecoded.header || !jwtDecoded.header.kid) {
        throw new Error('Token không hợp lệ hoặc thiếu kid');
      }

      const kid = jwtDecoded.header.kid;
      const certRes = await fetch(
        'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
      );
      if (!certRes.ok) {
        throw new Error('Không thể tải chứng chỉ công khai của Google');
      }
      const certs = await certRes.json();
      const cert = certs[kid];
      if (!cert) {
        throw new Error('Không tìm thấy chứng chỉ tương thích với kid của token');
      }

      const verified = jwt.verify(idToken, cert, {
        algorithms: ['RS256'],
        audience: projectId,
        issuer: `https://securetoken.google.com/${projectId}`,
        clockTolerance: 120,
      }) as any;

      decodedToken = {
        uid: verified.sub,
        email: verified.email,
        name: verified.name || verified.email?.split('@')[0],
        ...verified,
      };
    } catch (tokenError: any) {
      console.error('[AUTH SYNC] Lỗi giải mã và xác thực Google Token:', tokenError);
      return NextResponse.json(
        { error: 'Xác thực Google Token không hợp lệ: ' + tokenError.message },
        { status: 401 }
      );
    }

    const { uid, email, name } = decodedToken;

    if (!email) {
      return NextResponse.json({ error: 'Không tìm thấy Email trong token' }, { status: 400 });
    }

    if (!supabaseAdmin) {
      return NextResponse.json({ error: 'Lỗi cấu hình CSDL Supabase Admin' }, { status: 500 });
    }

    const cleanEmail = email.trim().toLowerCase();
    const isDefaultAdmin = cleanEmail === 'fprep.fschool@gmail.com';
    let profile = await findProfileByEmail(cleanEmail);

    if (profile) {
      // Chuẩn hóa email về chữ thường nếu cùng địa chỉ nhưng DB đang lưu chữ hoa
      if (profile.email && profile.email.toLowerCase() === cleanEmail && profile.email !== cleanEmail) {
        await supabaseAdmin
          .from('profiles')
          .update({ email: cleanEmail })
          .eq('id', profile.id);
        profile.email = cleanEmail;
      }

      // Đồng bộ UID nếu profile được Admin tạo trước (UUID tạm) và chưa có ràng buộc khóa ngoại
      if (profile.id !== uid) {
        console.log(`[AUTH SYNC] Kiểm tra đồng bộ UID: ${cleanEmail} (${profile.id} -> ${uid})`);

        const { data: studentDetails } = await supabaseAdmin
          .from('student_details')
          .select('*')
          .eq('student_id', profile.id)
          .maybeSingle();

        const { data: teacherClasses } = await supabaseAdmin
          .from('teacher_classes')
          .select('*')
          .eq('teacher_id', profile.id);

        if (studentDetails) {
          await supabaseAdmin.from('student_details').delete().eq('student_id', profile.id);
        }
        if (teacherClasses && teacherClasses.length > 0) {
          await supabaseAdmin.from('teacher_classes').delete().eq('teacher_id', profile.id);
        }

        const { error: updateIdErr } = await supabaseAdmin
          .from('profiles')
          .update({ id: uid })
          .eq('id', profile.id);

        if (!updateIdErr) {
          const oldId = profile.id;
          profile.id = uid;
          if (studentDetails) {
            await supabaseAdmin.from('student_details').insert({
              student_id: uid,
              mshs: studentDetails.mshs,
              full_name: studentDetails.full_name,
              class_id: studentDetails.class_id,
            });
          }
          if (teacherClasses && teacherClasses.length > 0) {
            await supabaseAdmin.from('teacher_classes').insert(
              teacherClasses.map((tc: any) => ({
                teacher_id: uid,
                class_id: tc.class_id,
                subject_id: tc.subject_id,
              }))
            );
          }
          console.log(`[AUTH SYNC] Đã đồng bộ UID thành công: ${oldId} -> ${uid}`);
        } else {
          // Nếu không đổi được ID do đã có dữ liệu liên kết, khôi phục lại và giữ nguyên profile.id
          console.warn(`[AUTH SYNC] Giữ nguyên profile.id=${profile.id} do ràng buộc dữ liệu:`, updateIdErr.message);
          if (studentDetails) {
            await supabaseAdmin.from('student_details').insert({
              student_id: profile.id,
              mshs: studentDetails.mshs,
              full_name: studentDetails.full_name,
              class_id: studentDetails.class_id,
            });
          }
          if (teacherClasses && teacherClasses.length > 0) {
            await supabaseAdmin.from('teacher_classes').insert(
              teacherClasses.map((tc: any) => ({
                teacher_id: profile.id,
                class_id: tc.class_id,
                subject_id: tc.subject_id,
              }))
            );
          }
        }
      }

      // Đảm bảo fprep.fschool@gmail.com luôn có vai trò admin
      if (isDefaultAdmin && profile.role !== 'admin') {
        const { data: updatedProfile } = await supabaseAdmin
          .from('profiles')
          .update({ role: 'admin' })
          .eq('id', profile.id)
          .select()
          .single();
        if (updatedProfile) {
          profile = updatedProfile;
        }
      }
    } else {
      // Tạo mới profile trên Supabase nếu chưa tồn tại
      const { data: newProfile, error: createError } = await supabaseAdmin
        .from('profiles')
        .insert({
          id: uid,
          email: cleanEmail,
          role: isDefaultAdmin ? 'admin' : 'student',
        })
        .select()
        .single();

      if (createError) {
        console.error('[AUTH SYNC] Lỗi tạo profile vào Supabase:', createError);
        return NextResponse.json(
          { error: 'Không thể tạo hồ sơ người dùng trên CSDL: ' + createError.message },
          { status: 500 }
        );
      }
      profile = newProfile;

      if (profile.role === 'student') {
        const fullName = name || cleanEmail.split('@')[0];
        const baseMshs = cleanEmail.split('@')[0].toUpperCase();

        const { error: stdErr } = await supabaseAdmin.from('student_details').insert({
          student_id: profile.id,
          mshs: baseMshs,
          full_name: fullName,
          class_id: null,
        });

        // Tránh lỗi trùng mshs làm gián đoạn đăng nhập
        if (stdErr && stdErr.code === '23505') {
          await supabaseAdmin.from('student_details').insert({
            student_id: profile.id,
            mshs: `${baseMshs}_${String(profile.id).slice(0, 4).toUpperCase()}`,
            full_name: fullName,
            class_id: null,
          });
        }
      }
    }

    const effectiveUserId = profile.id;
    const supabaseToken = signSessionToken({
      sub: effectiveUserId,
      email: cleanEmail,
      role: profile.role,
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: effectiveUserId,
        email: cleanEmail,
        role: profile.role,
      },
    });
    response.cookies.set('supabase-jwt', supabaseToken, {
      httpOnly: true,
      secure: isHttpsRequest(request),
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });
    return response;
  } catch (error: any) {
    console.error('[AUTH SYNC] Lỗi đồng bộ xác thực:', error);
    return NextResponse.json(
      { error: 'Xác thực không hợp lệ: ' + (error?.message || '') },
      { status: 401 }
    );
  }
}

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get('supabase-jwt')?.value;
    if (!token) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    const decoded = verifySessionToken(token);
    if (!decoded || !decoded.sub) {
      return NextResponse.json({ user: null }, { status: 200 });
    }

    let currentId = decoded.sub;
    let currentEmail = (decoded.email || '').trim().toLowerCase();
    let currentRole = decoded.role || 'student';

    // Luôn đối chiếu lại theo email chính xác trong CSDL để tự động sửa cookie cũ bị lệch vai trò
    let refreshedTokenToSet: string | null = null;
    if (supabaseAdmin) {
      let liveProfile: any = null;
      if (currentEmail) {
        liveProfile = await findProfileByEmail(currentEmail);
      }
      if (!liveProfile) {
        const { data: byId } = await supabaseAdmin
          .from('profiles')
          .select('id, email, role')
          .eq('id', currentId)
          .maybeSingle();
        if (byId) liveProfile = byId;
      }

      if (liveProfile) {
        const needsCookieRefresh =
          liveProfile.role !== currentRole || liveProfile.id !== currentId;
        currentId = liveProfile.id;
        currentEmail = liveProfile.email || currentEmail;
        currentRole = liveProfile.role;

        if (needsCookieRefresh) {
          refreshedTokenToSet = signSessionToken({
            sub: currentId,
            email: currentEmail,
            role: currentRole,
          });
        }
      }
    }

    const response = NextResponse.json({
      user: {
        id: currentId,
        email: currentEmail,
        role: currentRole,
      },
    });
    if (refreshedTokenToSet) {
      response.cookies.set('supabase-jwt', refreshedTokenToSet, {
        httpOnly: true,
        secure: isHttpsRequest(request),
        sameSite: 'lax',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
    }
    return response;
  } catch {
    return NextResponse.json({ user: null }, { status: 200 });
  }
}
