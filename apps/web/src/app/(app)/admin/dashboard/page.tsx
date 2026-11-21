import { redirect } from 'next/navigation';
import { ROUTES } from '@/lib/constants/routes.constants';

/** The admin home is the role-aware `/dashboard` (UI-2); this path is kept as an alias. */
export default function AdminDashboardPage() {
  redirect(ROUTES.DASHBOARD);
}
