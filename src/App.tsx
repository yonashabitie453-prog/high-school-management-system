import { useEffect, useRef, useState } from 'react';
import type {
  Announcement,
  AppLanguage,
  AppTheme,
  Assignment,
  AttendanceStatus,
  AuthUser,
  Book,
  BookLoan,
  CourseClass,
  FeeRecord,
  NavSection,
  ReportCardRemark,
  SchoolData,
  SchoolSettings,
  Student,
  Subject,
  Teacher,
  TimetableSlot,
} from './types';
import { getAllowedNavSections } from './utils/i18n';
import { LoginView, type LoginRoleTab } from './components/LoginView';
import { PortalView } from './components/PortalView';
import { Layout } from './components/Layout';
import { OverviewView } from './components/OverviewView';
import { StudentsView } from './components/StudentsView';
import { TeachersView } from './components/TeachersView';
import { ClassesView } from './components/ClassesView';
import { SubjectsView } from './components/SubjectsView';
import { TimetableView } from './components/TimetableView';
import { AttendanceView } from './components/AttendanceView';
import { GradebookView } from './components/GradebookView';
import { ReportCardsView } from './components/ReportCardsView';
import { LibraryView } from './components/LibraryView';
import { FeesView } from './components/FeesView';
import { ReportsView } from './components/ReportsView';
import { AnnouncementsView } from './components/AnnouncementsView';
import { SettingsView } from './components/SettingsView';

interface AuthStatus {
  needsSetup: boolean;
  schoolName: string;
  officeEmail: string;
  telegramHandle: string;
}

export default function App() {
  const [statusLoading, setStatusLoading] = useState(true);
  const [status, setStatus] = useState<AuthStatus>({
    needsSetup: false,
    schoolName: 'Meridian High School',
    officeEmail: 'yonashabitie7@gmail.com',
    telegramHandle: 'mariyamenatie21',
  });

  // Session token kept strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [lastUsername, setLastUsername] = useState('');
  const [lastRole, setLastRole] = useState<LoginRoleTab>('admin');
  const [signedOutNotice, setSignedOutNotice] = useState(false);

  const [language, setLanguage] = useState<AppLanguage>('en');
  const [theme, setTheme] = useState<AppTheme>('light');

  const [data, setData] = useState<SchoolData | null>(null);
  const [dataError, setDataError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [activeSection, setActiveSection] = useState<NavSection>('overview');
  const [quickAddStudentOpen, setQuickAddStudentOpen] = useState(false);

  const hasLoadedRef = useRef(false);
  const saveTimerRef = useRef<number | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  const refreshStatus = async () => {
    try {
      const res = await fetch('/api/auth/status');
      if (res.ok) {
        const json = (await res.json()) as AuthStatus;
        setStatus(json);
      }
    } catch {
      // keep default contact fallback
    } finally {
      setStatusLoading(false);
    }
  };

  useEffect(() => {
    refreshStatus();
  }, []);

  // Load school data after authentication
  useEffect(() => {
    if (!authToken) {
      setData(null);
      hasLoadedRef.current = false;
      return;
    }

    let active = true;
    setDataError('');
    fetch('/api/school-data', {
      headers: { Authorization: `Bearer ${authToken}` },
    })
      .then((res) => res.json().then((json) => ({ ok: res.ok, status: res.status, json })))
      .then(({ ok, status: httpStatus, json }) => {
        if (!active) return;
        if (httpStatus === 401) {
          setAuthToken(null);
          setCurrentUser(null);
          return;
        }
        if (!ok) {
          setDataError(json.error || 'Unable to load school records.');
          return;
        }
        setData(json as SchoolData);
        hasLoadedRef.current = true;
      })
      .catch(() => {
        if (active) setDataError('Unable to reach the server to load records.');
      });

    return () => {
      active = false;
    };
  }, [authToken]);

  const commitData = (updater: (prev: SchoolData) => SchoolData) => {
    setData((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      if (authToken && hasLoadedRef.current) {
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          setSaveError('');
          fetch('/api/school-data', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify(next),
          })
            .then((res) => {
              if (!res.ok) {
                setSaveError('Some changes could not be saved. Please try again.');
              }
            })
            .catch(() => {
              setSaveError('Unable to save changes to the server.');
            });
        }, 250);
      }
      return next;
    });
  };

  const mapRoleToTab = (role: AuthUser['role']): LoginRoleTab => {
    if (role === 'student' || role === 'parent') return role;
    if (role === 'teacher' || role === 'staff') return 'teacher';
    return 'admin';
  };

  const handleAuthenticated = (token: string, user: AuthUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setLastUsername(user.username);
    setLastRole(mapRoleToTab(user.role));
    setSignedOutNotice(false);
    setActiveSection('overview');
    setStatus((prev) => ({ ...prev, needsSetup: false }));
  };

  const handleLogout = async () => {
    if (currentUser) {
      setLastUsername(currentUser.username);
      setLastRole(mapRoleToTab(currentUser.role));
    }
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // ignore network errors on sign out
      }
    }
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    setAuthToken(null);
    setCurrentUser(null);
    setData(null);
    setSaveError('');
    setDataError('');
    setSignedOutNotice(true);
    setActiveSection('overview');
    refreshStatus();
  };

  const handleQuickAddStudent = () => {
    setActiveSection('students');
    setQuickAddStudentOpen(true);
  };

  if (statusLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading portal...
      </div>
    );
  }

  if (!authToken || !currentUser) {
    return (
      <LoginView
        needsSetup={status.needsSetup}
        schoolName={status.schoolName}
        officeEmail={status.officeEmail}
        telegramHandle={status.telegramHandle}
        initialUsername={lastUsername}
        initialRole={lastRole}
        signedOutNotice={signedOutNotice}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (dataError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-lg p-6 text-center space-y-4">
          <p className="text-sm text-red-700">{dataError}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="px-4 py-2 text-sm font-medium text-white bg-navy-800 rounded-md hover:bg-navy-700"
          >
            Back to Sign In
          </button>
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading school records...
      </div>
    );
  }

  // Student and Parent read-only portal view
  if (currentUser.role === 'student' || currentUser.role === 'parent') {
    return <PortalView data={data} currentUser={currentUser} onLogout={handleLogout} />;
  }

  const allowedSections = getAllowedNavSections(currentUser.role);
  const safeSection = allowedSections.includes(activeSection) ? activeSection : 'overview';

  // CRUD Handlers
  const addStudent = (student: Student) =>
    commitData((prev) => ({ ...prev, students: [...prev.students, student] }));

  const updateStudent = (student: Student) =>
    commitData((prev) => ({
      ...prev,
      students: prev.students.map((s) => (s.id === student.id ? student : s)),
    }));

  const deleteStudent = (studentId: string) =>
    commitData((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== studentId),
      classes: prev.classes.map((c) => ({
        ...c,
        studentIds: c.studentIds.filter((id) => id !== studentId),
      })),
      attendance: prev.attendance.filter((r) => r.studentId !== studentId),
      grades: prev.grades.filter((g) => g.studentId !== studentId),
      fees: (prev.fees ?? []).filter((f) => f.studentId !== studentId),
    }));

  const addTeacher = (teacher: Teacher) =>
    commitData((prev) => ({ ...prev, teachers: [...prev.teachers, teacher] }));

  const updateTeacher = (teacher: Teacher) =>
    commitData((prev) => ({
      ...prev,
      teachers: prev.teachers.map((t) => (t.id === teacher.id ? teacher : t)),
    }));

  const deleteTeacher = (teacherId: string) =>
    commitData((prev) => ({
      ...prev,
      teachers: prev.teachers.filter((t) => t.id !== teacherId),
      classes: prev.classes.map((c) => (c.teacherId === teacherId ? { ...c, teacherId: '' } : c)),
    }));

  const addClass = (cls: CourseClass) =>
    commitData((prev) => ({ ...prev, classes: [...prev.classes, cls] }));

  const updateClass = (cls: CourseClass) =>
    commitData((prev) => ({
      ...prev,
      classes: prev.classes.map((c) => (c.id === cls.id ? cls : c)),
    }));

  const deleteClass = (classId: string) =>
    commitData((prev) => {
      const removedAsgIds = new Set(
        prev.assignments.filter((a) => a.classId === classId).map((a) => a.id)
      );
      return {
        ...prev,
        classes: prev.classes.filter((c) => c.id !== classId),
        assignments: prev.assignments.filter((a) => a.classId !== classId),
        grades: prev.grades.filter((g) => !removedAsgIds.has(g.assignmentId)),
        attendance: prev.attendance.filter((r) => r.classId !== classId),
        timetables: (prev.timetables ?? []).filter((tt) => tt.classId !== classId),
      };
    });

  const addSubject = (subject: Subject) =>
    commitData((prev) => ({ ...prev, subjects: [...(prev.subjects ?? []), subject] }));

  const updateSubject = (subject: Subject) =>
    commitData((prev) => ({
      ...prev,
      subjects: (prev.subjects ?? []).map((s) => (s.id === subject.id ? subject : s)),
    }));

  const deleteSubject = (id: string) =>
    commitData((prev) => ({
      ...prev,
      subjects: (prev.subjects ?? []).filter((s) => s.id !== id),
      timetables: (prev.timetables ?? []).filter((tt) => tt.subjectId !== id),
    }));

  const addTimetableSlot = (slot: TimetableSlot) =>
    commitData((prev) => ({ ...prev, timetables: [...(prev.timetables ?? []), slot] }));

  const deleteTimetableSlot = (id: string) =>
    commitData((prev) => ({
      ...prev,
      timetables: (prev.timetables ?? []).filter((tt) => tt.id !== id),
    }));

  const setAttendance = (
    date: string,
    classId: string,
    studentId: string,
    statusValue: AttendanceStatus,
    note?: string
  ) =>
    commitData((prev) => {
      const id = `att-${date}-${classId}-${studentId}`;
      const existing = prev.attendance.find(
        (r) => r.date === date && r.classId === classId && r.studentId === studentId
      );
      if (existing) {
        return {
          ...prev,
          attendance: prev.attendance.map((r) =>
            r.id === existing.id ? { ...r, status: statusValue, note } : r
          ),
        };
      }
      return {
        ...prev,
        attendance: [...prev.attendance, { id, date, classId, studentId, status: statusValue, note }],
      };
    });

  const markAllPresent = (date: string, classId: string) =>
    commitData((prev) => {
      const cls = prev.classes.find((c) => c.id === classId);
      if (!cls) return prev;
      const updated = [...prev.attendance];
      for (const studentId of cls.studentIds) {
        const idx = updated.findIndex(
          (r) => r.date === date && r.classId === classId && r.studentId === studentId
        );
        if (idx >= 0) {
          updated[idx] = { ...updated[idx], status: 'Present' };
        } else {
          updated.push({
            id: `att-${date}-${classId}-${studentId}`,
            date,
            classId,
            studentId,
            status: 'Present',
          });
        }
      }
      return { ...prev, attendance: updated };
    });

  const addAssignment = (assignment: Assignment) =>
    commitData((prev) => ({ ...prev, assignments: [...prev.assignments, assignment] }));

  const deleteAssignment = (assignmentId: string) =>
    commitData((prev) => ({
      ...prev,
      assignments: prev.assignments.filter((a) => a.id !== assignmentId),
      grades: prev.grades.filter((g) => g.assignmentId !== assignmentId),
    }));

  const updateGrade = (assignmentId: string, studentId: string, score: number | null) =>
    commitData((prev) => {
      const idx = prev.grades.findIndex(
        (g) => g.assignmentId === assignmentId && g.studentId === studentId
      );
      if (idx >= 0) {
        const nextGrades = [...prev.grades];
        nextGrades[idx] = { assignmentId, studentId, score };
        return { ...prev, grades: nextGrades };
      }
      return { ...prev, grades: [...prev.grades, { assignmentId, studentId, score }] };
    });

  const saveReportCardRemark = (remark: ReportCardRemark) =>
    commitData((prev) => {
      const existing = prev.reportCardRemarks ?? [];
      const idx = existing.findIndex(
        (r) => r.studentId === remark.studentId && r.term === remark.term
      );
      const next = [...existing];
      if (idx >= 0) next[idx] = remark;
      else next.push(remark);
      return { ...prev, reportCardRemarks: next };
    });

  const addBook = (book: Book) =>
    commitData((prev) => ({ ...prev, books: [...(prev.books ?? []), book] }));

  const updateBook = (book: Book) =>
    commitData((prev) => ({
      ...prev,
      books: (prev.books ?? []).map((b) => (b.id === book.id ? book : b)),
    }));

  const deleteBook = (bookId: string) =>
    commitData((prev) => ({
      ...prev,
      books: (prev.books ?? []).filter((b) => b.id !== bookId),
      bookLoans: (prev.bookLoans ?? []).filter((l) => l.bookId !== bookId),
    }));

  const issueLoan = (loan: BookLoan) =>
    commitData((prev) => ({
      ...prev,
      bookLoans: [loan, ...(prev.bookLoans ?? [])],
      books: (prev.books ?? []).map((b) =>
        b.id === loan.bookId ? { ...b, availableCopies: Math.max(0, b.availableCopies - 1) } : b
      ),
    }));

  const returnLoan = (loanId: string) =>
    commitData((prev) => {
      const target = (prev.bookLoans ?? []).find((l) => l.id === loanId);
      if (!target || target.status === 'Returned') return prev;
      return {
        ...prev,
        bookLoans: (prev.bookLoans ?? []).map((l) =>
          l.id === loanId
            ? { ...l, status: 'Returned', returnedDate: new Date().toISOString().slice(0, 10) }
            : l
        ),
        books: (prev.books ?? []).map((b) =>
          b.id === target.bookId
            ? { ...b, availableCopies: Math.min(b.totalCopies, b.availableCopies + 1) }
            : b
        ),
      };
    });

  const addFee = (fee: FeeRecord) =>
    commitData((prev) => ({ ...prev, fees: [fee, ...(prev.fees ?? [])] }));

  const updateFee = (fee: FeeRecord) =>
    commitData((prev) => ({
      ...prev,
      fees: (prev.fees ?? []).map((f) => (f.id === fee.id ? fee : f)),
    }));

  const deleteFee = (feeId: string) =>
    commitData((prev) => ({ ...prev, fees: (prev.fees ?? []).filter((f) => f.id !== feeId) }));

  const addAnnouncement = (item: Announcement) =>
    commitData((prev) => ({ ...prev, announcements: [item, ...prev.announcements] }));

  const updateAnnouncement = (item: Announcement) =>
    commitData((prev) => ({
      ...prev,
      announcements: prev.announcements.map((a) => (a.id === item.id ? item : a)),
    }));

  const deleteAnnouncement = (id: string) =>
    commitData((prev) => ({
      ...prev,
      announcements: prev.announcements.filter((a) => a.id !== id),
    }));

  const updateSettings = (settings: SchoolSettings) =>
    commitData((prev) => ({ ...prev, settings }));

  const importData = (nextData: SchoolData) => commitData(() => nextData);

  const resetData = async () => {
    setSaveError('');
    try {
      const res = await fetch('/api/school-data/reset', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) {
        setSaveError('Unable to reset data.');
        return;
      }
      const next = (await res.json()) as SchoolData;
      setData(next);
    } catch {
      setSaveError('Unable to reset data.');
    }
  };

  return (
    <Layout
      activeSection={safeSection}
      onNavigate={setActiveSection}
      settings={data.settings}
      currentUser={currentUser}
      language={language}
      theme={theme}
      onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'am' : 'en'))}
      onToggleTheme={() => setTheme((th) => (th === 'light' ? 'dark' : 'light'))}
      onLogout={handleLogout}
      onQuickAddStudent={handleQuickAddStudent}
    >
      {saveError && (
        <div
          role="alert"
          className="mb-4 px-4 py-2.5 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md"
        >
          {saveError}
        </div>
      )}
      {safeSection === 'overview' && (
        <OverviewView
          data={data}
          language={language}
          onNavigate={setActiveSection}
          onOpenAttendance={() => setActiveSection('attendance')}
        />
      )}
      {safeSection === 'students' && (
        <StudentsView
          data={data}
          onAddStudent={addStudent}
          onUpdateStudent={updateStudent}
          onDeleteStudent={deleteStudent}
          forceAddModalOpen={quickAddStudentOpen}
          onCloseForceAddModal={() => setQuickAddStudentOpen(false)}
        />
      )}
      {safeSection === 'teachers' && (
        <TeachersView
          data={data}
          onAddTeacher={addTeacher}
          onUpdateTeacher={updateTeacher}
          onDeleteTeacher={deleteTeacher}
        />
      )}
      {safeSection === 'classes' && (
        <ClassesView
          data={data}
          onAddClass={addClass}
          onUpdateClass={updateClass}
          onDeleteClass={deleteClass}
        />
      )}
      {safeSection === 'subjects' && (
        <SubjectsView
          data={data}
          onAddSubject={addSubject}
          onUpdateSubject={updateSubject}
          onDeleteSubject={deleteSubject}
        />
      )}
      {safeSection === 'timetable' && (
        <TimetableView
          data={data}
          onAddSlot={addTimetableSlot}
          onDeleteSlot={deleteTimetableSlot}
        />
      )}
      {safeSection === 'attendance' && (
        <AttendanceView
          data={data}
          onSetAttendance={setAttendance}
          onMarkAllPresent={markAllPresent}
        />
      )}
      {safeSection === 'gradebook' && (
        <GradebookView
          data={data}
          onAddAssignment={addAssignment}
          onDeleteAssignment={deleteAssignment}
          onUpdateGrade={updateGrade}
        />
      )}
      {safeSection === 'report-cards' && (
        <ReportCardsView
          data={data}
          language={language}
          onSaveRemark={saveReportCardRemark}
        />
      )}
      {safeSection === 'library' && (
        <LibraryView
          data={data}
          onAddBook={addBook}
          onUpdateBook={updateBook}
          onDeleteBook={deleteBook}
          onIssueLoan={issueLoan}
          onReturnLoan={returnLoan}
        />
      )}
      {safeSection === 'fees' && (
        <FeesView
          data={data}
          onAddFee={addFee}
          onUpdateFee={updateFee}
          onDeleteFee={deleteFee}
        />
      )}
      {safeSection === 'reports' && <ReportsView data={data} />}
      {safeSection === 'announcements' && (
        <AnnouncementsView
          data={data}
          onAddAnnouncement={addAnnouncement}
          onUpdateAnnouncement={updateAnnouncement}
          onDeleteAnnouncement={deleteAnnouncement}
        />
      )}
      {safeSection === 'settings' && (
        <SettingsView
          data={data}
          currentUser={currentUser}
          authToken={authToken}
          onUpdateSettings={updateSettings}
          onImportData={importData}
          onResetData={resetData}
        />
      )}
    </Layout>
  );
}
