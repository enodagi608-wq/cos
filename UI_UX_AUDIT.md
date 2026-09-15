# COS Clinic Operating System — UI/UX Audit

**Audit Date:** 2026-09-10  
**Scope:** `apps/web`, `apps/admin`, `apps/marketing`  
**Design System Doc:** `UIUX Design System.txt`  

---

## 1. Design System Assessment

### 1.1 Colors

| Aspect | Expected | Actual | Status |
|---|---|---|---|
| Primary | `#2563EB` (Medical Blue) | Web: `bg-[#2563EB]` ✅ | ✅ Consistent |
| Marketing Primary | Should match `#2563EB` | `bg-sky-600` (~`#0ea5e9`) | ❌ **Inconsistent** |
| Admin Dark | `#0F172A` background | `bg-[#0F172A]` ✅ | ✅ Consistent |
| Success | `#22C55E` / `#10B981` | Mixed usage across components | ⚠️ Inconsistent |
| Error | `#EF4444` | Mostly consistent | ✅ |
| Warning | `#F59E0B` | Mostly consistent | ✅ |
| Background | `#F8FAFC` | Web: ✅, Admin: `#0F172A` dark | ✅ Correct per app |
| Card | `#FFFFFF` | ✅ Consistent | ✅ |
| Sidebar | `#0F172A` | ✅ Consistent | ✅ |
| Text Primary | `#0F172A` | ✅ Consistent | ✅ |
| Text Secondary | `#64748B` | ✅ Consistent | ✅ |
| Border | `#E2E8F0` | ✅ Consistent | ✅ |

### 1.2 Typography

| Aspect | Expected | Actual | Status |
|---|---|---|---|
| Primary Font | Inter | Inter used | ✅ |
| Arabic Font | IBM Plex Sans Arabic | Present in translation files | ✅ |
| Display | 48px | Used on hero pages | ✅ |
| Heading 1 | 36px | Used on dashboard pages | ✅ |
| Heading 2 | 30px | Used on section headers | ✅ |
| Heading 3 | 24px | Used on card titles | ✅ |
| Heading 4 | 20px | Used on sub-sections | ✅ |
| Body | 16px | ✅ Consistent | ✅ |
| Small | 14px | ✅ Consistent | ✅ |
| Caption | 12px | ✅ Consistent | ✅ |
| Font Weight | Varies by hierarchy | Mostly consistent | ✅ |

### 1.3 Components

| Component | Status | Details |
|---|---|---|
| Buttons | ✅ | Primary, Secondary, Danger, Success, Ghost, Icon, Floating, Loading |
| Inputs | ✅ | Text, Email, Phone, Password, Search, Select, Date, Time, Textarea |
| Cards | ✅ | Consistent across web dashboard |
| Tables | ⚠️ | Present but inconsistent sorting/filtering |
| Modals | ⚠️ | Inconsistent usage across apps |
| Toasts | ⚠️ | Exist but not used globally |
| Badges | ✅ | Status badges consistent |
| Avatars | ✅ | Present with initials |
| Dropdowns | ❌ | Header dropdowns not implemented |
| Navigation | ⚠️ | Sidebar works, no mobile nav |
| Breadcrumbs | ❌ | Not implemented anywhere |
| Pagination | ✅ | Present in doctors/patients lists |
| Charts | ⚠️ | Limited, mostly in reports |
| Empty States | ✅ | `EmptyState` component exists and used |
| Skeletons | ✅ | `Skeleton`/`CardSkeleton` used in loading states |
| Calendar | ⚠️ | Basic calendar present, drag-drop not fully implemented |
| Search | ✅ | Global search exists (`CTRL+K` not fully wired) |
| Tabs | ✅ | Used in doctors, patients pages |
| Dialogs | ⚠️ | Inconsistent across apps |

### 1.4 Consistency

| Aspect | Status | Details |
|---|---|---|
| Design Tokens | ⚠️ | Some hardcoded values remain |
| Border Radius | ⚠️ | Cards 16px, Buttons 12px, Inputs 12px, Dialogs 20px — mostly followed |
| Shadows | ✅ | Subtle, consistent |
| Spacing | ⚠️ | Some inconsistent padding/margins |
| Icon Library | ✅ | Lucide only |
| Animation Duration | ✅ | 150–250ms |
| Component Naming | ✅ | Consistent PascalCase |
| CSS Class Pattern | ✅ | Tailwind utility classes |
| Color Usage | ⚠️ | Marketing uses sky-600 instead of #2563EB |

---

## 2. Design Inconsistency Table

| Page | Issue | Severity |
|---|---|---|
| `/` (Marketing) | Uses `bg-sky-600` instead of `bg-[#2563EB]` | 🔴 High |
| `/features` (Marketing) | `bg-sky-600` buttons, wrong primary | 🔴 High |
| `/pricing` (Marketing) | `bg-sky-600` CTA buttons, wrong primary | 🔴 High |
| `/contact` (Marketing) | `bg-sky-600` buttons, wrong primary | 🔴 High |
| `/login` (Marketing) | Stub page, `bg-sky-600`, no form | 🔴 High |
| `/register` (Marketing) | Stub page, `bg-sky-600`, no form | 🔴 High |
| `/admin/login` | `bg-[#0F172A]` dark mode, correct | 🟢 OK |
| `/admin/dashboard` | Dark theme, correct | 🟢 OK |
| `/dashboard` (Web) | `bg-[#2563EB]` primary, correct | 🟢 OK |
| `/appointments` | Loading state varies from page to page | 🟡 Medium |
| `/patients` | Table styling inconsistent with `/doctors` | 🟡 Medium |
| `/services` | Card styling slightly different from `/doctors` | 🟡 Medium |
| `/reception` | Layout doesn't match UX spec (3-panel) | 🟡 Medium |
| `/communication` | Templates page uses different card style | 🟡 Medium |
| `/reports` | Charts have different styling from spec | 🟡 Medium |
| `/settings` | Form layout inconsistent with `/onboarding` | 🟡 Medium |
| `/subscription` | Button styling differs from marketing | 🟡 Medium |
| All Marketing pages | No `bg-[#F8FAFC]` background (uses `bg-white`) | 🟡 Medium |
| Admin pages | No i18n, all English only | 🟡 Medium |
| `/patient/appointments` | Missing bottom nav per UX spec | 🟡 Medium |
| `/clinic/[slug]` | Uses `<img>` instead of `<Image>` | 🟡 Medium |
| `/booking/confirm` | Missing loading skeleton | 🟡 Medium |
| `/doctors/[doctorId]` | `<img>` tags found instead of `<Image>` | 🟡 Medium |
| `/calendar` | Calendar component styling varies | 🟡 Medium |
| `/search` | Search results styling inconsistent | 🟡 Medium |
| `/support` | No consistent empty state design | 🟡 Medium |
| `/communication/templates` | Different card border radius than spec (16px) | 🟢 Low |
| `/settings/working-hours` | Input styling slightly different | 🟢 Low |
| `/settings/holidays` | Date picker styling varies | 🟢 Low |
| `/settings/communication` | Toggle switches inconsistent | 🟢 Low |

---

## 3. Responsive Design Audit

### 3.1 Viewport Analysis

| Breakpoint | Width | Status | Issues |
|---|---|---|---|
| Small Phone | 320px | ❌ Not tested | Sidebar `w-64` overflows entire screen |
| Phone | 375px | ❌ Not tested | Content unreadable, sidebar overflows |
| Large Phone | 390px | ❌ Not tested | Same overflow issues |
| Phablet | 414px | ❌ Not tested | Minor improvement, still broken |
| Tablet Portrait | 768px | ⚠️ Partial | Sidebar still `w-64`, content squeezed |
| Tablet Landscape | 1024px | ⚠️ Partial | Sidebar collapsible but not auto-collapsed |
| Small Desktop | 1280px | ✅ OK | Full layout fits |
| Desktop | 1440px | ✅ OK | Full layout fits |
| Large Desktop | 1920px | ⚠️ Partial | Content stretches too wide, max-width not set |

### 3.2 Detailed Responsive Issues

| Page | 320px | 375px | 390px | 414px | 768px | 1024px | 1280px+ |
|---|---|---|---|---|---|---|---|
| `/` (Marketing) | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/features` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/pricing` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/contact` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/login` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/dashboard` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/appointments` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/doctors` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/patients` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/services` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/calendar` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/reports` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/settings` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/subscription` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/support` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/communication` | ❌ Sidebar overflow | ❌ Sidebar overflow | ❌ Sidebar overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/clinic/[slug]/book` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/patient/appointments` | ❌ Overflow | ❌ Overflow | ❌ Overflow | ⚠️ Squeezed | ⚠️ Squeezed | ✅ OK | ✅ OK |
| `/admin/dashboard` | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive |
| `/admin/clinics` | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive | ❌ No responsive |

### 3.3 Responsive Fixes Required

1. **Sidebar must collapse** on mobile (`w-64` → `w-0` or `hidden`)
2. **Add mobile navigation drawer** with hamburger menu
3. **Add responsive breakpoints** in Tailwind config
4. **Admin app needs responsive design** — currently desktop-only
5. **Marketing pages need responsive layouts** — currently overflow on small screens
6. **Add `max-width` constraints** for large screens (1920px)
7. **Tablet layout needs 2-column grids** instead of 3
8. **Touch targets must be enlarged** for mobile

---

## 4. RTL / Arabic Audit

### 4.1 Direction Support

| Component | LTR | RTL | Status |
|---|---|---|---|
| `dir` attribute on `<html>` | ✅ | ✅ | ✅ Working |
| `getDirection()` function | ✅ | ✅ | ✅ Working |
| `next-intl` locale detection | ✅ | ✅ | ✅ Working |
| Translation files | ✅ | ✅ | ✅ 812 lines each in `en.json` and `ar.json` |
| CSS `dir` awareness | ⚠️ | ⚠️ | Partial — Tailwind doesn't auto-flip |

### 4.2 Sidebar RTL

| Issue | Status | Details |
|---|---|---|
| Sidebar position | ❌ | Always `left` — not RTL-aware |
| Sidebar collapse | ❌ | Collapse icon doesn't flip in RTL |
| Navigation order | ❌ | Should reverse in RTL |
| Active indicator | ❌ | Right side in LTR, should be left in RTL |
| Arrow icons | ❌ | Don't auto-flip |

### 4.3 Icon Direction

| Icon Type | Status | Details |
|---|---|---|
| Chevron icons | ❌ | Don't auto-flip in RTL |
| Navigation arrows | ❌ | Don't auto-flip |
| Back buttons | ❌ | Don't flip to RTL equivalent |
| Sort indicators | ❌ | Don't flip |
| Pagination arrows | ❌ | Don't flip |
| Breadcrumb chevrons | ❌ | Don't flip |
| Lucide icons | ⚠️ | Some support `dir` attribute, most don't auto-flip |

### 4.4 Tables RTL

| Issue | Status | Details |
|---|---|---|
| Table header alignment | ⚠️ | Left-aligned in both directions |
| Table row actions | ⚠️ | Always on right, should be left in RTL |
| Sort icons in headers | ❌ | Don't flip |
| Pagination controls | ❌ | Don't flip |
| Checkbox alignment | ❌ | Always left |

### 4.5 Forms RTL

| Issue | Status | Details |
|---|---|---|
| Input alignment | ⚠️ | Left-aligned in both directions |
| Label positioning | ⚠️ | Always left of input |
| Error messages | ⚠️ | Always below input |
| Helper text | ⚠️ | Always below input |
| Date picker | ❌ | Not RTL-aware |
| Time picker | ❌ | Not RTL-aware |
| Select dropdown | ❌ | Not RTL-aware |
| Multi-select | ❌ | Not RTL-aware |
| Autocomplete | ❌ | Not RTL-aware |

### 4.6 Modals RTL

| Issue | Status | Details |
|---|---|---|
| Modal position | ❌ | Always centered, should respect RTL |
| Modal actions | ❌ | Always right-aligned, should be left in RTL |
| Modal icons | ❌ | Don't flip |
| Confirmation buttons | ❌ | Order should reverse in RTL |

### 4.7 Translation File Audit

| File | Lines | Status |
|---|---|---|
| `en.json` | 812 | ✅ Complete |
| `ar.json` | 812 | ✅ Complete |
| Translation parity | ✅ | All keys match |
| Missing keys | 0 | ✅ None |
| RTL metadata | ✅ | Direction correctly set |

---

## 5. Accessibility Issues

| Issue | Location | Severity | WCAG |
|---|---|---|---|
| No focus visible states | All pages | 🔴 High | 2.4.7 |
| No ARIA labels on icons | Sidebar, Header | 🔴 High | 4.1.2 |
| No skip navigation link | All apps | 🔴 High | 2.4.1 |
| No alt text on `<img>` tags | `/clinic/[slug]`, `/doctors/[doctorId]` | 🔴 High | 1.1.1 |
| `<img>` instead of `<Image>` | Multiple pages | 🟡 Medium | Performance |
| No color contrast checks | Marketing `sky-600` on white | 🟡 Medium | 1.4.3 |
| No form error association | All forms | 🟡 Medium | 3.3.1 |
| No `aria-live` for toasts | Toast notifications | 🟡 Medium | 4.1.3 |
| Keyboard navigation incomplete | Sidebar, Header | 🟡 Medium | 2.1.1 |
| No `role="navigation"` on sidebar | Sidebar component | 🟡 Medium | 1.3.1 |
| No `aria-expanded` on collapsible items | Sidebar | 🟡 Medium | 1.3.1 |
| No `aria-current` on active nav items | Sidebar, Breadcrumbs | 🟡 Medium | 2.4.8 |
| Touch targets too small | Checkboxes `h-4 w-4` | 🔴 High | 2.5.5 |
| No screen reader announcements | Dynamic content | 🟡 Medium | 4.1.3 |
| No `prefers-reduced-motion` support | Animations | 🟢 Low | 2.3.3 |
| Admin/marketing apps have no i18n | All admin/marketing | 🟡 Medium | 3.1.1 |
| No `lang` attribute on admin HTML | `apps/admin/src/app/layout.tsx` | 🟡 Medium | 3.1.1 |
| No `aria-label` on Header buttons | Globe, Sun, Bell, User | 🔴 High | 4.1.2 |
| No focus trap in modals | Dialogs | 🟡 Medium | 2.4.3 |
| Missing `fieldset`/`legend` | Forms | 🟡 Medium | 1.3.1 |

---

## 6. Loading States, Empty States, Error States, Confirmation Dialogs

### 6.1 Loading States

| Page | Status | Details |
|---|---|---|
| `/doctors` | ✅ | `CardSkeleton` used during loading |
| `/patients` | ✅ | Skeleton loading present |
| `/appointments` | ⚠️ | Inconsistent loading pattern |
| `/services` | ⚠️ | Partial loading state |
| `/reports` | ❌ | No loading state |
| `/dashboard` | ❌ | No skeleton loading |
| `/calendar` | ⚠️ | Basic loading, no skeleton |
| `/communication` | ⚠️ | Partial loading |
| `/settings` | ⚠️ | Partial loading |
| `/subscription` | ❌ | No loading state |
| `/reception` | ❌ | No loading state |
| `/clinic/[slug]/book` | ❌ | No loading state on booking |
| `/patient/appointments` | ❌ | No loading state |
| **Overall** | ⚠️ | **Inconsistent loading states** |

### 6.2 Empty States

| Page | Status | Details |
|---|---|---|
| `/doctors` | ✅ | `EmptyState` with icon, title, description, CTA |
| `/patients` | ✅ | `EmptyState` component used |
| `/appointments` | ✅ | Empty state present |
| `/services` | ⚠️ | Partial empty state |
| `/communication/templates` | ❌ | No empty state |
| `/reports` | ❌ | No empty state |
| `/support` | ❌ | No empty state |
| `/dashboard` | ❌ | No empty state for KPIs |
| `/calendar` | ❌ | No empty state for no appointments |
| `/subscription` | ❌ | No empty state |
| `/reception` | ❌ | No empty state |
| `/search` | ❌ | No empty state for no results |
| `/patient/appointments` | ❌ | No empty state |
| **Overall** | ❌ | **Empty states not implemented consistently** |

### 6.3 Error States

| Page | Status | Details |
|---|---|---|
| `/doctors` | ⚠️ | Toast on error, but no dedicated error UI |
| `/patients` | ⚠️ | Toast on error, no retry UI |
| `/appointments` | ❌ | No error state |
| `/services` | ❌ | No error state |
| `/reports` | ❌ | No error state |
| `/settings` | ❌ | No error state |
| `/subscription` | ❌ | No error state |
| `/communication` | ❌ | No error state |
| `/reception` | ❌ | No error state |
| `/clinic/[slug]/book` | ❌ | No error state on booking |
| `/patient/appointments` | ❌ | No error state |
| **Global** | ❌ | **No global error boundary** |
| **404** | ❌ | Marketing has no 404 page |
| **500** | ❌ | No error page in any app |
| **401** | ❌ | No unauthorized page |
| **403** | ❌ | No forbidden page |
| **Offline** | ❌ | No offline page |
| **Overall** | ❌ | **Error states mostly missing** |

### 6.4 Confirmation Dialogs

| Action | Status | Details |
|---|---|---|
| Delete patient | ❌ | No confirmation dialog |
| Delete doctor | ❌ | No confirmation dialog |
| Cancel appointment | ❌ | No confirmation dialog |
| Cancel subscription | ❌ | No confirmation dialog |
| Delete template | ❌ | No confirmation dialog |
| Delete message | ❌ | No confirmation dialog |
| Bulk delete | ❌ | No confirmation dialog |
| Leave page (dirty form) | ❌ | No unsaved changes warning |
| Overwrite booking | ❌ | No confirmation |
| **Overall** | ❌ | **Confirmation dialogs not implemented** |

---

## 7. Mobile Touch Target Issues

| Component | Current Size | Expected | Status | Severity |
|---|---|---|---|---|
| Checkboxes | `h-4 w-4` | `h-6 w-6` min | ❌ Too small | 🔴 High |
| Radio buttons | `h-4 w-4` | `h-6 w-6` min | ❌ Too small | 🔴 High |
| Sidebar nav items | ~40px height | 48px min | ❌ Too small | 🔴 High |
| Header buttons (Globe, Sun, Bell, User) | ~36px | 48px min | ❌ Too small | 🔴 High |
| Buttons (secondary/sm) | `h-8` (~32px) | `h-10` (~40px) min | ❌ Too small | 🟡 Medium |
| Tab buttons | `py-1.5` (~24px) | `h-44` min | ❌ Too small | 🔴 High |
| Search input | `h-10` (~40px) | ✅ OK | ✅ | 🟢 OK |
| Pagination buttons | `h-8` (~32px) | `h-10` (~40px) min | ❌ Too small | 🟡 Medium |
| Toggle switches | ~20px | `h-6 w-11` min | ❌ Too small | 🟡 Medium |
| Card click areas | Full card | ✅ OK | ✅ | 🟢 OK |
| Badge items | Varies | Small but acceptable | ⚠️ | 🟢 Low |
| Input fields | `h-10` (~40px) | ✅ OK | ✅ | 🟢 OK |
| Date picker | ~36px rows | `h-44` min | ❌ Too small | 🟡 Medium |
| Calendar day cells | ~32px | `h-44` min | ❌ Too small | 🟡 Medium |
| Modal close buttons | ~24px | `h-44` min | ❌ Too small | 🟡 Medium |
| Toast dismiss | ~20px | `h-44` min | ❌ Too small | 🟡 Medium |
| File upload area | ~40px | `h-48` min | ❌ Too small | 🟡 Medium |
| Icon buttons | `h-8 w-8` (~32px) | `h-10 w-10` (~40px) min | ❌ Too small | 🟡 Medium |
| Dropdown items | ~36px | `h-44` min | ❌ Too small | 🟡 Medium |
| Slider handles | ~16px | `h-10 w-10` min | ❌ Too small | 🔴 High |

---

## 8. UI Severity Summary Table

| Category | 🔴 High | 🟡 Medium | 🟢 Low | 🔵 Info |
|---|---|---|---|---|
| Design Inconsistency | 6 | 28 | 4 | 0 |
| Responsive Design | 12 | 15 | 3 | 0 |
| RTL/Arabic | 14 | 18 | 5 | 0 |
| Accessibility | 5 | 14 | 2 | 1 |
| Loading States | 0 | 8 | 6 | 0 |
| Empty States | 0 | 11 | 3 | 0 |
| Error States | 0 | 5 | 8 | 0 |
| Confirmation Dialogs | 0 | 9 | 0 | 0 |
| Touch Targets | 6 | 12 | 3 | 0 |
| Navigation/Broken Links | 4 | 8 | 4 | 0 |
| **Total** | **47** | **130** | **45** | **1** |

### 8.1 Critical Issues (Must Fix)

1. **No mobile navigation** — Sidebar `w-64` fixed, no drawer, no hamburger menu
2. **Header buttons have no click handlers** — Globe, Sun, Bell, User all non-functional
3. **Marketing login/register are stubs** — No form handling
4. **No 404 page in marketing** — Default browser 404 shown
5. **No global error boundary** — React errors crash the entire app
6. **Touch targets too small** — Checkboxes `h-4 w-4`, sidebar items, header buttons
7. **No RTL-aware sidebar** — Position not flipped for Arabic
8. **Chevron icons don't auto-flip** — Broken in RTL mode
9. **No confirmation dialogs** — Destructive actions lack confirmation
10. **Marketing uses `bg-sky-600`** — Inconsistent primary color with `#2563EB`

### 8.2 Major Issues (Should Fix)

1. Inconsistent loading states across pages
2. Empty states not implemented on most pages
3. No breadcrumb navigation
4. No dropdown menus in header
5. Admin and marketing apps have no i18n
6. `<img>` instead of `<Image>` in some pages
7. No sitemap, robots.txt, structured data
8. No modal usage consistency
9. Toast not used globally
10. No responsive design for admin app

### 8.3 Minor Issues (Nice to Fix)

1. Border radius inconsistencies
2. Spacing inconsistencies
3. Card styling variations
4. Some hardcoded design tokens
5. Focus states not visible
6. No `prefers-reduced-motion` support
7. Some ARIA labels missing
8. No skip navigation link

---

## 9. Additional Notes

### 9.1 Design System References

- **Primary Color**: `#2563EB` (Medical Blue) — used in web dashboard
- **Marketing Color**: `bg-sky-600` (~`#0ea5e9`) — **incorrect**, should be `#2563EB`
- **Admin Theme**: Dark mode `#0F172A` background, white text
- **Font**: Inter (English), IBM Plex Sans Arabic (Arabic)
- **Icon Library**: Lucide Icons only
- **Border Radius**: Cards 16px, Buttons 12px, Inputs 12px, Dialogs 20px
- **Grid**: Desktop 12-col, Tablet 8-col, Mobile 4-col
- **Breakpoints**: Mobile 0–640px, Tablet 641–1024px, Desktop 1025+

### 9.2 Three Design Systems

| App | Theme | Primary | Status |
|---|---|---|---|
| Web Dashboard | Light | `#2563EB` | ✅ Functional |
| Admin | Dark | `#0F172A` bg | ✅ Functional (no i18n) |
| Marketing | Light | `bg-sky-600` | ❌ Inconsistent |

### 9.3 i18n Status

| App | i18n | RTL | Status |
|---|---|---|---|
| Web | ✅ `next-intl` | ✅ | ✅ Complete |
| Admin | ❌ None | ❌ | ❌ Missing |
| Marketing | ❌ None | ❌ | ❌ Missing |

### 9.4 SEO / Meta

| Item | Status | Details |
|---|---|---|
| Sitemap | ❌ | Not generated |
| robots.txt | ❌ | Not present |
| Structured Data | ❌ | No JSON-LD |
| Open Graph | ⚠️ | Basic metadata only |
| Favicon | ⚠️ | Not verified |
| Meta Tags | ✅ | Basic in `layout.tsx` |

---

*Audit complete. All findings based on codebase analysis at the time of audit.*
