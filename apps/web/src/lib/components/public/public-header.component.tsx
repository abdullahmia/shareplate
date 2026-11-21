'use client';

import { Menu } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { LanguageSwitcher } from '@/lib/components/shell/language-switcher.component';
import { PUBLIC_HEADER_LINKS } from '@/lib/constants/public-pages.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Sheet } from '@/lib/ui/sheet.ui';
import { cn } from '@/lib/utils/cn.utils';

const isCurrent = (pathname: string, href: string) => pathname === href;

/**
 * Header of every public page (FR-58): brand, page links, the `EN | বাংলা` toggle and sign-in.
 * Below the `lg` breakpoint the links move into a drawer opened from a menu button (UI-1).
 */
export function PublicHeader() {
  const dictionary = useUiStore((s) => s.dictionary);
  const pathname = usePathname() ?? '/';
  const [menuOpen, setMenuOpen] = React.useState(false);
  const menuButtonRef = React.useRef<HTMLButtonElement>(null);
  const nav = dictionary.publicNav;

  // Close the drawer after navigating
  React.useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  // Lift the bar off the page with a shadow once the content scrolls under it
  const [scrolled, setScrolled] = React.useState(false);
  React.useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={cn(
        'sticky top-0 z-40 border-b backdrop-blur-xl transition-[background-color,box-shadow,border-color] duration-300',
        scrolled ? 'border-slate-200/80 bg-white/80 shadow-sm shadow-slate-900/5' : 'border-transparent bg-white/60',
      )}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <BrandMark />

        <nav aria-label={nav.label} className="hidden lg:block">
          <ul className="flex items-center gap-1">
            {PUBLIC_HEADER_LINKS.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isCurrent(pathname, link.href) ? 'page' : undefined}
                  className={cn(
                    'rounded-full px-3.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700',
                    isCurrent(pathname, link.href)
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
                  )}
                >
                  {nav[link.labelKey]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <div className="hidden items-center gap-2 lg:flex">
            <Link
              href={ROUTES.LOGIN}
              className="rounded-full px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              {dictionary.nav.login}
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-emerald-700/20 transition hover:-translate-y-0.5 hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
            >
              {dictionary.nav.register}
            </Link>
          </div>
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label={nav.openMenu}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white/70 text-slate-700 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 lg:hidden"
          >
            <Menu aria-hidden="true" className="h-5 w-5" />
          </button>
        </div>
      </div>

      <Sheet
        open={menuOpen}
        onOpenChange={setMenuOpen}
        title={nav.menuTitle}
        closeLabel={nav.closeMenu}
        triggerRef={menuButtonRef}
      >
        <nav aria-label={nav.label}>
          <ul className="space-y-1">
            {[{ href: ROUTES.HOME, labelKey: 'home' as const }, ...PUBLIC_HEADER_LINKS].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={isCurrent(pathname, link.href) ? 'page' : undefined}
                  onClick={() => setMenuOpen(false)}
                  className={cn(
                    'block rounded-lg px-3 py-3 text-base font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700',
                    isCurrent(pathname, link.href)
                      ? 'bg-emerald-50 text-emerald-800'
                      : 'text-slate-800 hover:bg-slate-100',
                  )}
                >
                  {nav[link.labelKey]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-6 grid gap-2 border-t border-slate-200 pt-6">
          <Link
            href={ROUTES.LOGIN}
            onClick={() => setMenuOpen(false)}
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-center text-sm font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            {dictionary.nav.login}
          </Link>
          <Link
            href={ROUTES.REGISTER}
            onClick={() => setMenuOpen(false)}
            className="rounded-lg bg-emerald-700 px-4 py-2.5 text-center text-sm font-semibold text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
          >
            {dictionary.nav.register}
          </Link>
        </div>
      </Sheet>
    </header>
  );
}
