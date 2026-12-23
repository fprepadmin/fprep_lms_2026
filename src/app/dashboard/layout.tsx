'use client';

import React, { useEffect, useState, useRef } from 'react';
import { useAuth } from '@/lib/auth-context';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { createSupabaseClient } from '@/lib/supabase';
import { 
  GraduationCap, LogOut, BookOpen, User, 
  Menu, X, Sun, Moon, Home, ChevronRight,
  Users, ClipboardList, Activity, Library, MessageSquare,
  Bell, AlertTriangle, Wrench, Sparkles, Zap, Award, Flame, Trophy
} from 'lucide-react';
import Footer from '@/components/Footer';
import MaintenanceScreen from '@/components/MaintenanceScreen';
import { getMaintenanceStatus, setMaintenanceStatus } from '@/lib/maintenance';
import { calculateGamification } from '@/lib/gamification';

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const mainRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(false);
  const [isMaintenance, setIsMaintenance] = useState(false);

  useEffect(() => {
    const checkMaintenance = () => {
      setIsMaintenance(getMaintenanceStatus());
    };
    checkMaintenance();
    window.addEventListener('maintenance_status_changed', checkMaintenance);
    return () => window.removeEventListener('maintenance_status_changed', checkMaintenance);
  }, []);

  const [profileInfo, setProfileInfo] = useState<{
    fullName: string;
    className: string;
    mshs: string;
    roleName: string;
    classBackgroundUrl?: string | null;
    xp?: number;
    level?: number;
    streakDays?: number;
  } | null>(null);

  useEffect(() => {
    if (!user) {
      setProfileInfo(null);
      return;
    }

    const loadProfile = async () => {
      let roleName = 'Student';
      if (user.role === 'admin') roleName = 'Admin';
      else if (user.role === 'teacher') roleName = 'Teach';
      else if (user.role === 'head_of_department') roleName = 'HOD';

      if (user.role === 'student') {
        try {
          const res = await fetch('/api/student/gamification');
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.stats) {
              setProfileInfo({
                fullName: data.profile?.fullName || (user.email ? user.email.split('@')[0] : 'Học sinh'),
                mshs: data.profile?.mshs || (user.email ? user.email.split('@')[0].toUpperCase() : 'Chưa cập nhật'),
                className: data.profile?.className || 'Chưa xếp lớp',
                classBackgroundUrl: data.profile?.classBackgroundUrl || null,
                roleName,
                xp: data.stats.totalXp,
                level: data.stats.level,
                streakDays: data.stats.streakDays
              });
              return;
            }
          }
        } catch (e) {
          console.error('Error fetching student gamification from API:', e);
        }
        const defaultName = user.email ? user.email.split('@')[0] : 'Học sinh';
        const defaultMshs = user.email ? user.email.split('@')[0].toUpperCase() : 'Chưa cập nhật';
        setProfileInfo({
          fullName: defaultName,
          mshs: defaultMshs,
          className: 'Chưa xếp lớp',
          roleName,
          xp: 0,
          level: 1,
          streakDays: 0
        });
      } else if (user.role === 'teacher' || user.role === 'head_of_department') {
        let fullName = user.role === 'head_of_department' ? 'Trưởng Bộ Môn' : 'Giáo viên';

        try {
          const res = await fetch('/api/teacher/profile-settings');
          if (res.ok) {
            const profileData = await res.json();
            if (profileData?.success && profileData?.settings?.fullName) {
              fullName = profileData.settings.fullName;
            }
          }
        } catch (e) {
          console.error('Error fetching teacher profile settings:', e);
        }

        let subjectName = 'Chưa phân công';
        try {
          const supabaseClient = createSupabaseClient();
          const { data } = await supabaseClient
            .from('teacher_classes')
            .select('subjects(name)')
            .eq('teacher_id', user.id)
            .limit(1);

          if (data && data.length > 0) {
            subjectName = (data[0] as any).subjects?.name || 'Chưa phân công';
          }
        } catch (e) {
          console.error('Error fetching teacher subject:', e);
        }

        setProfileInfo({
          fullName,
          className: '',
          mshs: '',
          roleName,
          subjectName
        } as any);
      } else {
        let fullName = user.email.split('@')[0];
        fullName = fullName.charAt(0).toUpperCase() + fullName.slice(1);
        if (user.role === 'admin') fullName = 'Quản trị viên';

        setProfileInfo({
          fullName,
          className: '',
          mshs: '',
          roleName
        });
      }
    };

    loadProfile();

    const handleGamificationSync = (e: any) => {
      const stats = e.detail;
      if (stats) {
        setProfileInfo(prev => prev ? {
          ...prev,
          xp: stats.totalXp,
          level: stats.level,
          streakDays: stats.streakDays
        } : null);
      }
    };
    window.addEventListener('fprep_gamification_sync', handleGamificationSync);
    return () => window.removeEventListener('fprep_gamification_sync', handleGamificationSync);
  }, [user]);

  useEffect(() => {
    // Tự động kiểm tra Dark Mode của hệ thống
    const isDark = document.documentElement.classList.contains('dark');
    setDarkMode(isDark);
  }, []);

  // Tự động kéo lên đầu trang khi thay đổi tuyến đường (Scroll to top on navigation)
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [pathname]);

  const toggleDarkMode = () => {
    const nextDark = !darkMode;
    setDarkMode(nextDark);
    if (nextDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  };

  const handleLogout = async () => {
    await logout();
    router.push('/');
  };

  useEffect(() => {
    if (!loading && !user) {
      window.location.replace('/');
    }
  }, [loading, user]);

  // Trình hiển thị trạng thái đang tải chuyên nghiệp
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-sm font-bold text-muted-foreground animate-pulse">Đang tải...</p>
        </div>
      </div>
    );
  }

  // Nếu chưa đăng nhập, tự động chuyển hướng về trang đăng nhập thay vì để trắng màn hình
  if (!user) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background space-y-4">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        <p className="text-sm font-bold text-muted-foreground">Đang xác thực...</p>
      </div>
    );
  }

  // Định tuyến cấu hình các mục Menu theo vai trò (Role-based Navigation)
  const menuConfigs = {
    student: [
      { name: 'Trang chủ', path: '/dashboard/student', icon: <Home className="h-4.5 w-4.5" /> },
      { name: 'Bảng vàng', path: '/dashboard/student/leaderboard', icon: <Trophy className="h-4.5 w-4.5" /> },
      { name: 'Học liệu', path: '/dashboard/student/subjects', icon: <BookOpen className="h-4.5 w-4.5" /> },
      { name: 'Luyện đề', path: '/dashboard/student/exams', icon: <ClipboardList className="h-4.5 w-4.5" /> },
      { name: 'Lớp học', path: '/dashboard/student/classroom', icon: <Users className="h-4.5 w-4.5" /> },
      { name: 'Hỏi đáp', path: '/dashboard/student/support', icon: <MessageSquare className="h-4.5 w-4.5" /> }
    ],
    teacher: [
      { name: 'Trang chủ', path: '/dashboard/teacher', icon: <Home className="h-4.5 w-4.5" /> },
      { name: 'Học sinh', path: '/dashboard/teacher/students', icon: <Users className="h-4.5 w-4.5" /> },
      { name: 'Xếp hạng', path: '/dashboard/teacher/leaderboard', icon: <Trophy className="h-4.5 w-4.5" /> },
      { name: 'Học liệu', path: '/dashboard/teacher/materials', icon: <Library className="h-4.5 w-4.5" /> },
      { name: 'Đề thi', path: '/dashboard/teacher/exams', icon: <ClipboardList className="h-4.5 w-4.5" /> },
      { name: 'Hỏi đáp', path: '/dashboard/teacher/support', icon: <MessageSquare className="h-4.5 w-4.5" /> }
    ],
    head_of_department: [
      { name: 'Trang chủ', path: '/dashboard/teacher', icon: <Home className="h-4.5 w-4.5" /> },
      { name: 'Học sinh', path: '/dashboard/teacher/students', icon: <Users className="h-4.5 w-4.5" /> },
      { name: 'Xếp hạng', path: '/dashboard/teacher/leaderboard', icon: <Trophy className="h-4.5 w-4.5" /> },
      { name: 'Phân lớp', path: '/dashboard/admin/users', icon: <Users className="h-4.5 w-4.5" /> },
      { name: 'Học liệu', path: '/dashboard/teacher/materials', icon: <Library className="h-4.5 w-4.5" /> },
      { name: 'Đề thi', path: '/dashboard/teacher/exams', icon: <ClipboardList className="h-4.5 w-4.5" /> },
      { name: 'Hỏi đáp', path: '/dashboard/teacher/support', icon: <MessageSquare className="h-4.5 w-4.5" /> }
    ],
    admin: [
      { name: 'Tổng quan', path: '/dashboard/admin', icon: <Home className="h-4.5 w-4.5" /> },
      { name: 'Tài khoản & Lớp', path: '/dashboard/admin/users', icon: <Users className="h-4.5 w-4.5" /> },
      { name: 'Thông báo', path: '/dashboard/admin/announcements', icon: <Bell className="h-4.5 w-4.5" /> },
      { name: 'Nhật ký an ninh', path: '/dashboard/admin/logs', icon: <Activity className="h-4.5 w-4.5" /> }
    ]
  };

  const activeViewRole: 'student' | 'teacher' | 'head_of_department' | 'admin' =
    user.role === 'admin'
      ? pathname?.startsWith('/dashboard/teacher')
        ? 'teacher'
        : pathname?.startsWith('/dashboard/student')
          ? 'student'
          : 'admin'
      : user.role;

  const currentMenu = menuConfigs[activeViewRole] || [];
  const isStudent = activeViewRole === 'student';
  
  const getRoleBadge = (role: string) => {
    switch (role) {
      case 'admin':
        return <span className="bg-red-500/10 text-red-500 border border-red-500/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase">Quản trị</span>;
      case 'teacher':
        return <span className="bg-blue-500/10 text-blue-500 border border-blue-500/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase">Giáo viên</span>;
      case 'head_of_department':
        return <span className="bg-purple-500/10 text-purple-500 border border-purple-500/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase">Trưởng bộ môn</span>;
      default:
        return <span className="bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase">Học sinh</span>;
    }
  };

  if (isMaintenance && user?.role === 'student') {
    return <MaintenanceScreen />;
  }

  // Khi đang trong phòng thi trực tuyến: Ẩn thanh điều hướng chung và Footer để tránh đè giao diện
  const isExamSession = Boolean(
    pathname && 
    pathname.startsWith('/dashboard/student/exams/') && 
    pathname !== '/dashboard/student/exams'
  );

  if (isExamSession) {
    return (
      <div className="min-h-screen bg-[#F4F7FC] text-[#14213D] w-full font-body">
        {children}
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-gradient-to-br from-[#EDF3FF] via-[#F4F7FC] to-[#EAF2FF] text-[#14213D] dark:from-[#061028] dark:via-[#071535] dark:to-[#061028] dark:text-[#F1F5F9] flex flex-col transition-colors duration-300 relative w-full overflow-x-hidden font-body ${isMaintenance ? 'pt-8' : ''}`} suppressHydrationWarning>
      
      {/* FUTURE BLUE 2.0 AI LEARNING LIGHT BACKGROUND */}
      <div className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none">
        {/* Ambient subtle light glows */}
        <div className="absolute -top-40 left-1/4 w-[650px] h-[650px] bg-[#1746D1]/12 dark:bg-[#087CFF]/16 rounded-full blur-[130px] pointer-events-none" />
        <div className="absolute top-1/3 -right-40 w-[550px] h-[550px] bg-[#00DFFF]/12 dark:bg-[#00DFFF]/12 rounded-full blur-[130px] pointer-events-none" />
        <div className="absolute bottom-10 left-10 w-[550px] h-[550px] bg-[#087CFF]/10 dark:bg-[#1746D1]/14 rounded-full blur-[130px] pointer-events-none" />
        {/* Subtle AI Grid */}
        <div className="absolute inset-0 bg-[radial-gradient(#1746D1_0.85px,transparent_0.85px)] [background-size:24px_24px] opacity-[0.14] dark:opacity-20" />
      </div>

      {/* MAINTENANCE WARNING BANNER CHO GIÁO VIÊN / ADMIN */}
      {isMaintenance && user?.role !== 'student' && (
        <div className="bg-amber-500/15 border-b border-amber-500/30 text-amber-700 dark:text-amber-300 px-4 py-1.5 text-xs font-semibold flex items-center justify-between fixed top-0 left-0 right-0 z-50 backdrop-blur-md">
          <div className="max-w-[1400px] mx-auto w-full flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 truncate">
              <Wrench className="w-3.5 h-3.5 text-amber-500 animate-pulse shrink-0" />
              <span className="truncate">
                <strong className="uppercase">Chế độ bảo trì đang BẬT:</strong> Học sinh hiện không thể truy cập hệ thống.
              </span>
            </div>
            {user?.role === 'admin' && (
              <button
                onClick={() => setMaintenanceStatus(false)}
                className="px-2.5 py-0.5 rounded bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] shadow-sm transition-colors shrink-0"
              >
                Tắt Bảo Trì
              </button>
            )}
          </div>
        </div>
      )}

      {/* 1. TOP NAVIGATION BAR DÀNH CHO DESKTOP CHUẨN FPT AI LEARNING - FUTURE BLUE 2.0 */}
      <header className={`hidden md:flex h-[72px] fixed ${isMaintenance ? 'top-8' : 'top-0'} left-0 right-0 z-40 px-4 sm:px-6 lg:px-8 select-none backdrop-blur-2xl transition-all ${
        isStudent
          ? 'bg-gradient-to-r from-[#0B1B55] via-[#1746D1] to-[#087CFF] text-white border-b border-[#00DFFF]/35 shadow-[0_8px_30px_-6px_rgba(23,70,209,0.45)]'
          : 'bg-white/95 dark:bg-[#0B1B55]/95 border-b border-[#E2E8F0] dark:border-[#1B317A] shadow-[0_4px_20px_-4px_rgba(11,27,85,0.05)]'
      }`}>
        
        {/* Chỉ viền gradient phát sáng công nghệ sắc nét ở đỉnh */}
        <div className={`absolute top-0 left-0 right-0 h-[2.5px] ${
          isStudent
            ? 'bg-gradient-to-r from-[#00DFFF] via-white/80 to-[#00DFFF] shadow-[0_1px_12px_rgba(0,223,255,0.65)]'
            : 'bg-gradient-to-r from-[#0B1B55] via-[#1746D1] via-[#087CFF] to-[#00DFFF] shadow-[0_1px_10px_rgba(23,70,209,0.35)]'
        }`} />

        <div className="max-w-[1440px] w-full mx-auto flex items-center justify-between gap-4 lg:gap-6">
          
          {/* Cụm Logo */}
          <div className="flex items-center gap-3 lg:gap-5">
            <Link
              href="/"
              className={`flex items-center group shrink-0 ${
                isStudent ? 'bg-white/95 px-2.5 py-1 rounded-xl shadow-sm ring-1 ring-white/40' : ''
              }`}
            >
              <img 
                src="/logo_ngang.png" 
                alt="FPREP Logo" 
                className={`${isStudent ? 'h-8' : 'h-9'} w-auto object-contain transition-transform group-hover:scale-105 duration-200`} 
              />
            </Link>
            
            <div className={`h-5 w-px hidden lg:block ${isStudent ? 'bg-white/25' : 'bg-border/70'}`} />

            {/* Menu Điều Hướng dạng Floating Dock cao cấp */}
            <nav className={`flex items-center gap-1 p-1.5 rounded-2xl backdrop-blur-md ${
              isStudent
                ? 'bg-[#06123B]/45 border border-white/20 shadow-inner'
                : 'bg-[#F1F5F9]/80 dark:bg-[#061226]/80 border border-[#E2E8F0] dark:border-blue-900/50 shadow-2xs'
            }`}>
              {currentMenu.map((item, idx) => {
                const isActive = pathname === item.path;
                return (
                  <Link
                    key={idx}
                    href={item.path}
                    className={`whitespace-nowrap flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-[13px] transition-all duration-200 active:scale-95 ${
                      isStudent
                        ? isActive
                          ? 'bg-white text-[#0B1B55] shadow-[0_4px_14px_rgba(0,223,255,0.35)] font-black'
                          : 'text-blue-50/90 hover:text-white hover:bg-white/15 font-bold'
                        : isActive
                          ? 'bg-[#0B1B55] dark:bg-blue-600 text-white shadow-xs font-black'
                          : 'text-[#64748B] dark:text-slate-300 hover:text-[#14213D] hover:bg-white/80 dark:hover:bg-slate-800/60 font-extrabold'
                    }`}
                  >
                    <span className={
                      isStudent
                        ? (isActive ? 'text-[#1746D1]' : 'text-[#00DFFF]')
                        : (isActive ? 'text-[#00DFFF] dark:text-white' : 'text-[#64748B] dark:text-slate-400')
                    }>
                      {item.icon}
                    </span>
                    {item.name}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Cụm công cụ bên phải tinh gọn (Chuyển góc nhìn cho Admin + Gamification + Profile + Theme + Logout) */}
          <div className="flex items-center gap-2.5">
            {user.role === 'admin' && (
              <div className={`hidden xl:flex items-center gap-1 p-1 rounded-xl border text-[11px] font-extrabold ${
                isStudent
                  ? 'bg-[#06123B]/55 border-white/25 text-white'
                  : 'bg-[#F1F5F9] dark:bg-[#061226]/80 border-[#E2E8F0] dark:border-blue-900/50 text-[#64748B]'
              }`}>
                <Link
                  href="/dashboard/admin"
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    activeViewRole === 'admin'
                      ? 'bg-[#1746D1] text-white shadow-2xs'
                      : isStudent ? 'text-blue-100 hover:bg-white/15' : 'hover:text-[#14213D] dark:hover:text-white'
                  }`}
                >
                  Admin
                </Link>
                <Link
                  href="/dashboard/teacher"
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    activeViewRole === 'teacher'
                      ? 'bg-[#1746D1] text-white shadow-2xs'
                      : isStudent ? 'text-blue-100 hover:bg-white/15' : 'hover:text-[#14213D] dark:hover:text-white'
                  }`}
                >
                  Giáo viên
                </Link>
                <Link
                  href="/dashboard/student"
                  className={`px-2.5 py-1 rounded-lg transition-colors ${
                    activeViewRole === 'student'
                      ? 'bg-white text-[#0B1B55] shadow-2xs'
                      : 'hover:text-[#14213D] dark:hover:text-white'
                  }`}
                >
                  Học sinh
                </Link>
              </div>
            )}
            
            {/* Gamification Capsule tinh gọn */}
            {isStudent && profileInfo && (
              <div className="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-2xl bg-[#06123B]/50 border border-amber-300/45 shadow-sm backdrop-blur-md whitespace-nowrap">
                <span className="px-2.5 py-0.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 text-[#0B1B55] font-black text-xs shadow-2xs whitespace-nowrap">
                  Cấp {profileInfo.level ?? 1}
                </span>
                <span className="text-xs font-black text-white font-ui whitespace-nowrap">
                  {(profileInfo.xp ?? 0).toLocaleString()} <span className="text-[10px] text-amber-300 font-extrabold">XP</span>
                </span>
              </div>
            )}

            {/* User profile capsule tinh gọn */}
            {profileInfo && (
              <div className={`flex items-center gap-2.5 pl-1.5 pr-3 py-1.5 rounded-2xl border shadow-2xs transition-all whitespace-nowrap ${
                isStudent
                  ? 'bg-white/12 border-white/25 hover:border-[#00DFFF]/70 backdrop-blur-md'
                  : 'bg-white dark:bg-[#0c1e3d]/80 border-[#E2E8F0] dark:border-blue-900/50 hover:border-[#1746D1]/40'
              }`}>
                <div className="relative shrink-0">
                  <div className={`w-8 h-8 rounded-xl bg-gradient-to-tr from-[#0B1B55] via-[#1746D1] to-[#087CFF] text-white flex items-center justify-center font-black text-xs shadow-xs tracking-wider ${
                    isStudent ? 'ring-2 ring-[#00DFFF]/50' : 'ring-2 ring-blue-500/20'
                  }`}>
                    {profileInfo.fullName[0].toUpperCase()}
                  </div>
                  <span className={`absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full bg-emerald-400 ring-2 ${
                    isStudent ? 'ring-[#1239A8]' : 'ring-white dark:ring-[#071328]'
                  }`} />
                </div>
                <div className="text-left leading-tight hidden lg:block">
                  <span className={`block font-black text-[13px] tracking-tight truncate max-w-[140px] ${
                    isStudent ? 'text-white' : 'text-[#14213D] dark:text-white'
                  }`}>
                    {profileInfo.fullName}
                  </span>
                  <span className={`text-[11px] font-bold ${
                    isStudent ? 'text-[#00DFFF]' : 'text-[#1746D1] dark:text-blue-400'
                  }`}>
                    {isStudent ? profileInfo.className : profileInfo.roleName}
                  </span>
                </div>
              </div>
            )}

            {/* Nút Đổi giao diện Sáng / Tối */}
            <button 
              onClick={toggleDarkMode}
              className={`w-9 h-9 rounded-xl flex items-center justify-center border shadow-2xs transition-all duration-200 active:scale-95 shrink-0 cursor-pointer ${
                isStudent
                  ? 'bg-white/12 border-white/25 text-white hover:bg-white/25 backdrop-blur-md'
                  : 'bg-white dark:bg-[#0c1e3d]/90 text-[#64748B] hover:text-[#14213D] hover:bg-slate-100 border-[#E2E8F0] dark:border-blue-900/50'
              }`}
              title="Đổi giao diện Sáng / Tối"
            >
              {darkMode ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Nút Đăng xuất dạng icon tinh gọn */}
            <button
              onClick={handleLogout}
              className={`w-9 h-9 rounded-xl flex items-center justify-center border shadow-2xs transition-all duration-200 active:scale-95 shrink-0 cursor-pointer ${
                isStudent
                  ? 'bg-white/12 border-white/25 text-white hover:bg-rose-500/30 hover:border-rose-300/50 hover:text-rose-100 backdrop-blur-md'
                  : 'text-[#64748B] hover:text-rose-600 hover:bg-rose-50 border-[#E2E8F0] dark:border-blue-900/50'
              }`}
              title="Đăng xuất"
            >
              <LogOut className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* 2. HEADER DÀNH CHO MOBILE */}
      <header className={`flex h-16 items-center justify-between px-4 md:hidden fixed ${isMaintenance ? 'top-8' : 'top-0'} left-0 right-0 z-40 shadow-xs backdrop-blur-xl border-b ${
        isStudent
          ? 'bg-gradient-to-r from-[#0B1B55] via-[#1746D1] to-[#087CFF] text-white border-[#00DFFF]/35'
          : 'bg-white/90 dark:bg-[#071328]/90 border-border/80'
      }`}>
        <button
          onClick={() => setSidebarOpen(true)}
          className={`p-2 border rounded-xl shadow-2xs active:scale-95 transition-transform ${
            isStudent ? 'bg-white/15 border-white/25 text-white' : 'border-border/80 bg-card'
          }`}
        >
          <Menu className="h-5 w-5" />
        </button>
        
        <Link
          href="/"
          className={`flex items-center gap-1.5 ${
            isStudent ? 'bg-white/95 px-2.5 py-0.5 rounded-lg shadow-xs' : ''
          }`}
        >
          <img src="/logo_ngang.png" alt="FPREP Logo" className={`${isStudent ? 'h-8' : 'h-9'} w-auto object-contain`} />
        </Link>

        <button 
          onClick={toggleDarkMode}
          className={`p-2 border rounded-xl shadow-2xs active:scale-95 transition-transform ${
            isStudent ? 'bg-white/15 border-white/25 text-white' : 'border-border/80 bg-card'
          }`}
        >
          {darkMode ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className={`h-4 w-4 ${isStudent ? 'text-white' : 'text-primary'}`} />}
        </button>
      </header>

      {/* 3. SIDEBAR MOBILE DRAWER OVERLAY */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 bg-background/95 md:hidden transition-all duration-300 flex flex-col">
          <div className="flex h-16 items-center justify-between px-4 border-b border-border bg-card">
            <div className="flex items-center gap-2">
              <img src="/logo_ngang.png" alt="FPREP Logo" className="h-10 w-auto object-contain" />
            </div>
            <button onClick={() => setSidebarOpen(false)} className="p-2 border border-border rounded-lg bg-background">
              <X className="h-5 w-5" />
            </button>
          </div>
          
          <div className="p-4 border-b border-border bg-muted/20">
            {profileInfo && (
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary border border-primary/20 shrink-0">
                  {profileInfo.fullName[0].toUpperCase()}
                </div>
                <div className="min-w-0 space-y-1">
                  <span className="block text-sm font-extrabold text-foreground">{profileInfo.fullName}</span>
                  <div className="text-[10px] text-muted-foreground font-semibold space-y-0.5">
                    {user.role === 'student' ? (
                      <>
                        <p>Lớp: <span className="font-bold text-primary">{profileInfo.className}</span></p>
                        <p>MSHS: <span className="font-bold text-secondary">{profileInfo.mshs}</span></p>
                      </>
                    ) : (user.role === 'teacher' || user.role === 'head_of_department') ? (
                      <p>Môn: <span className="font-bold text-primary">{(profileInfo as any).subjectName || 'Chưa phân công'}</span></p>
                    ) : null}
                  </div>
                  <div className="pt-1">
                    <span className="bg-primary/10 text-primary border border-primary/20 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider">
                      {profileInfo.roleName}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          <nav className="flex-1 p-4 space-y-2 overflow-y-auto">
            {user.role === 'admin' && (
              <div className="grid grid-cols-3 gap-1.5 p-1.5 rounded-xl bg-muted/60 border border-border mb-3">
                <Link
                  href="/dashboard/admin"
                  onClick={() => setSidebarOpen(false)}
                  className={`text-center py-1.5 rounded-lg text-xs font-extrabold ${activeViewRole === 'admin' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
                >
                  Admin
                </Link>
                <Link
                  href="/dashboard/teacher"
                  onClick={() => setSidebarOpen(false)}
                  className={`text-center py-1.5 rounded-lg text-xs font-extrabold ${activeViewRole === 'teacher' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
                >
                  Giáo viên
                </Link>
                <Link
                  href="/dashboard/student"
                  onClick={() => setSidebarOpen(false)}
                  className={`text-center py-1.5 rounded-lg text-xs font-extrabold ${activeViewRole === 'student' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground'}`}
                >
                  Học sinh
                </Link>
              </div>
            )}
            {currentMenu.map((item, idx) => (
              <Link
                key={idx}
                href={item.path}
                onClick={() => setSidebarOpen(false)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-colors ${pathname === item.path ? 'bg-primary text-primary-foreground' : 'hover:bg-muted text-muted-foreground'}`}
              >
                {item.icon} {item.name}
              </Link>
            ))}
            
            <button
              onClick={handleLogout}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold text-destructive hover:bg-destructive/10 transition-colors mt-8"
            >
              <LogOut className="h-5 w-5" /> Đăng xuất
            </button>
          </nav>
        </div>
      )}

      {/* 4. MAIN CONTENT CONTAINER (Stretched to 1400px widescreen layout) */}
      <div className="flex-1 flex flex-col min-w-0 pt-16 md:pt-[70px] w-full max-w-full relative z-10 teacher-workspace admin-workspace student-workspace student-exams-workspace">
        <main ref={mainRef} className="w-full max-w-[1400px] mx-auto min-w-0 p-3.5 sm:p-5 lg:p-6 flex-1">
          <div className="w-full max-w-full min-w-0">
            {children}
          </div>
        </main>
        
        {/* FOOTER ĐỒNG BỘ TOÀN HỆ THỐNG */}
        <Footer />
      </div>

    </div>
  );
}
