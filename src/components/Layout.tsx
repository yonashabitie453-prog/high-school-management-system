import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  BookOpen,
  BookMarked,
  CalendarClock,
  CalendarCheck,
  ClipboardList,
  FileText,
  Megaphone,
  Settings,
  Menu,
  X,
  Plus,
  LogOut,
  Mail,
  Send,
  Library,
  Wallet,
  BarChart3,
  Sun,
  Moon,
  Languages,
} from 'lucide-react';
import type {
  AppLanguage,
  AppTheme,
  AuthUser,
  NavSection,
  SchoolSettings,
} from '../types';
import { getTodayISO, PRINCIPAL_AVATAR_URL } from '../data/seedData';
import {
  getAllowedNavSections,
  NAV_LABELS,
  ROLE_LABELS,
  toEthiopianDate,
  UI_TEXT,
} from '../utils/i18n';
import { Avatar } from './ui/Avatar';

interface LayoutProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  settings: SchoolSettings;
  currentUser: AuthUser;
  language: AppLanguage;
  theme: AppTheme;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
  onLogout: () => void;
  onQuickAddStudent: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: {
  id: NavSection;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'overview', icon: LayoutDashboard },
  { id: 'students', icon: Users },
  { id: 'teachers', icon: GraduationCap },
  { id: 'classes', icon: BookOpen },
  { id: 'subjects', icon: BookMarked },
  { id: 'timetable', icon: CalendarClock },
  { id: 'attendance', icon: CalendarCheck },
  { id: 'gradebook', icon: ClipboardList },
  { id: 'report-cards', icon: FileText },
  { id: 'library', icon: Library },
  { id: 'fees', icon: Wallet },
  { id: 'reports', icon: BarChart3 },
  { id: 'announcements', icon: Megaphone },
  { id: 'settings', icon: Settings },
];

export function Layout({
  activeSection,
  onNavigate,
  settings,
  currentUser,
  language,
  theme,
  onToggleLanguage,
  onToggleTheme,
  onLogout,
  onQuickAddStudent,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const allowedSections = new Set(getAllowedNavSections(currentUser.role));
  const visibleNavItems = NAV_ITEMS.filter((item) => allowedSections.has(item.id));
  const canAddStudent =
    currentUser.role === 'admin' ||
    currentUser.role === 'director' ||
    currentUser.role === 'registrar';

  const labels = NAV_LABELS[language];
  const t = UI_TEXT[language];
  const ethDate = toEthiopianDate(getTodayISO(), language);

  const handleSelect = (id: NavSection) => {
    onNavigate(id);
    setMobileMenuOpen(false);
  };

  const nameParts = currentUser.displayName.trim().split(/\s+/);
  const firstName = nameParts[0] || currentUser.username;
  const lastName = nameParts.slice(1).join(' ') || '';
  const safeTelegram = (settings.telegramHandle || '')
    .replace(/^@/, '')
    .replace(/[^a-zA-Z0-9_]/g, '');

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleSelect('overview')}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#1e3a5f" />
            <path
              d="M7 19.5V9.5L14 14.5L21 9.5V19.5"
              stroke="#ffffff"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 truncate whitespace-nowrap">
            {settings.schoolName.replace(' School', '')}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800 rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5" aria-label="Primary navigation">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-navy-50 text-navy-800'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  active ? 'text-navy-800' : 'text-slate-400'
                }`}
              />
              <span>{labels[item.id]}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-3 border-t border-slate-100 space-y-1.5 text-xs text-slate-500 shrink-0">
        {settings.officeEmail && (
          <a
            href={`mailto:${settings.officeEmail}`}
            className="flex items-center gap-2 hover:text-navy-800 truncate transition-colors"
          >
            <Mail className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="truncate">{settings.officeEmail}</span>
          </a>
        )}
        {safeTelegram && (
          <a
            href={`https://t.me/${safeTelegram}`}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-2 hover:text-navy-800 truncate transition-colors"
          >
            <Send className="w-3.5 h-3.5 shrink-0 text-slate-400" />
            <span className="truncate">@{safeTelegram}</span>
          </a>
        )}
      </div>

      <div className="p-4 border-t border-slate-200 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              firstName={firstName}
              lastName={lastName || firstName}
              src={
                currentUser.photoUrl ||
                (currentUser.role === 'admin' ? PRINCIPAL_AVATAR_URL : undefined)
              }
              size="sm"
            />
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-900 truncate">
                {currentUser.displayName}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {currentUser.username} · {ROLE_LABELS[currentUser.role] || currentUser.role}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label={t.signOut}
            title={t.signOut}
            className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden flex bg-slate-900/40"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside className="w-64 h-full" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden xl:inline text-slate-500 whitespace-nowrap">
                {settings.schoolName}
              </span>
              <span className="hidden xl:inline text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate whitespace-nowrap">
                {labels[activeSection]}
              </span>
              <span className="hidden md:inline text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="hidden md:inline text-xs text-slate-500 whitespace-nowrap tabular-nums">
                {ethDate.formatted}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              title="Switch English / Amharic"
              className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Languages className="w-3.5 h-3.5 shrink-0" />
              <span>{language === 'en' ? 'አማርኛ' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? t.lightMode : t.darkMode}
              title={theme === 'dark' ? t.lightMode : t.darkMode}
              className="p-2 text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {canAddStudent && (
              <button
                type="button"
                onClick={onQuickAddStudent}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-navy-800 hover:bg-navy-700 rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">{t.addStudent}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline">{t.signOut}</span>
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
