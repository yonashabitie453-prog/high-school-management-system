import type { Assignment, AttendanceRecord, GradeEntry, GradingRule, Student } from '../types';

export const DEFAULT_GRADING_SCALE: GradingRule[] = [
  { letter: 'A', minScore: 90, gpaPoints: 4.0, remark: 'Excellent' },
  { letter: 'B', minScore: 80, gpaPoints: 3.0, remark: 'Very Good' },
  { letter: 'C', minScore: 70, gpaPoints: 2.0, remark: 'Good' },
  { letter: 'D', minScore: 50, gpaPoints: 1.0, remark: 'Satisfactory' },
  { letter: 'F', minScore: 0, gpaPoints: 0.0, remark: 'Fail' },
];

export const DEFAULT_PASS_MARK = 50;

export function getInitials(firstName: string, lastName: string): string {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
}

export function resolveGradingRule(
  pct: number | null,
  scale?: GradingRule[]
): GradingRule | null {
  if (pct === null || Number.isNaN(pct)) return null;
  const rules = [...(scale && scale.length > 0 ? scale : DEFAULT_GRADING_SCALE)].sort(
    (a, b) => b.minScore - a.minScore
  );
  return rules.find((r) => pct >= r.minScore) ?? rules[rules.length - 1] ?? null;
}

export function percentToLetter(pct: number | null, scale?: GradingRule[]): string {
  const rule = resolveGradingRule(pct, scale);
  return rule ? rule.letter : '—';
}

export function percentToRemark(pct: number | null, scale?: GradingRule[]): string {
  const rule = resolveGradingRule(pct, scale);
  return rule ? rule.remark : '—';
}

export function percentToGpaPoints(pct: number, scale?: GradingRule[]): number {
  const rule = resolveGradingRule(pct, scale);
  return rule ? rule.gpaPoints : 0;
}

export function computeStudentClassAverage(
  studentId: string,
  assignments: Assignment[],
  grades: GradeEntry[]
): number | null {
  let weightedSum = 0;
  let totalWeight = 0;

  for (const asg of assignments) {
    const entry = grades.find(
      (g) => g.assignmentId === asg.id && g.studentId === studentId
    );
    if (entry && entry.score !== null && asg.maxPoints > 0) {
      const pct = (entry.score / asg.maxPoints) * 100;
      const w = asg.weight > 0 ? asg.weight : 1;
      weightedSum += pct * w;
      totalWeight += w;
    }
  }

  if (totalWeight === 0) return null;
  return Math.round((weightedSum / totalWeight) * 10) / 10;
}

export function computeStudentGpa(
  studentId: string,
  classIds: string[],
  assignments: Assignment[],
  grades: GradeEntry[],
  scale?: GradingRule[]
): number | null {
  const points: number[] = [];
  for (const classId of classIds) {
    const clsAssignments = assignments.filter((a) => a.classId === classId);
    const avg = computeStudentClassAverage(studentId, clsAssignments, grades);
    if (avg !== null) {
      points.push(percentToGpaPoints(avg, scale));
    }
  }
  if (points.length === 0) return null;
  const mean = points.reduce((acc, v) => acc + v, 0) / points.length;
  return Math.round(mean * 100) / 100;
}

export function computeAttendanceRate(
  records: AttendanceRecord[]
): number | null {
  if (records.length === 0) return null;
  const presentEquivalent = records.filter(
    (r) => r.status === 'Present' || r.status === 'Late' || r.status === 'Excused'
  ).length;
  return Math.round((presentEquivalent / records.length) * 1000) / 10;
}

export function formatShortDate(iso: string): string {
  if (!iso) return '—';
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const date = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/**
 * Exports rows as UTF-8 BOM CSV so Microsoft Excel opens English and Amharic cleanly.
 */
export function downloadCSV(
  filename: string,
  headers: string[],
  rows: (string | number)[][]
): void {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function studentFullName(student: Student): string {
  return `${student.firstName} ${student.lastName}`;
}

export function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
