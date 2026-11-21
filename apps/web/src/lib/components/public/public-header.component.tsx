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

  // Draw a hairline under the bar once the content scrolls under it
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
        'sticky top-0 z-40 border-b bg-white/90 backdrop-blur-md transition-[border-color] duration-150 ease-calm',
        scrolled ? 'border-ink/8' : 'border-transparent',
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
                    'inline-flex h-9 items-center rounded-lg px-3 text-sm transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700',
                    isCurrent(pathname, link.href)
                      ? 'bg-paper text-ink'
                      : 'text-ink-2 hover:bg-paper hover:text-ink',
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
          <div className="hidden items-center gap-1 lg:flex">
            <Link
              href={ROUTES.LOGIN}
              className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-ink-2 transition-colors duration-150 ease-calm hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              {dictionary.nav.login}
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="inline-flex h-9 items-center rounded-lg bg-ink px-4 text-sm font-medium text-white transition-[background-color,transform] duration-150 ease-calm hover:bg-ink/85 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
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
            className="inline-flex h-10 w-10 items-center justify-center rounded-lg border border-ink/12 bg-white text-ink-2 transition-colors duration-150 ease-calm hover:bg-paper hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 lg:hidden"
          >
            <Menu aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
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
                    'block rounded-lg px-3 py-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700',
                    isCurrent(pathname, link.href) ? 'bg-paper text-ink' : 'text-ink-2 hover:bg-paper hover:text-ink',
                  )}
                >
                  {nav[link.labelKey]}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="mt-6 grid gap-2 border-t border-ink/8 pt-6">
          <Link
            href={ROUTES.LOGIN}
            onClick={() => setMenuOpen(false)}
            className="rounded-lg border border-ink/12 px-4 py-3 text-center text-sm font-medium text-ink hover:bg-paper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
          >
            {dictionary.nav.login}
          </Link>
          <Link
            href={ROUTES.REGISTER}
            onClick={() => setMenuOpen(false)}
            className="rounded-lg bg-ink px-4 py-3 text-center text-sm font-medium text-white hover:bg-ink/85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
          >
            {dictionary.nav.register}
          </Link>
        </div>
      </Sheet>
    </header>
  );
}
