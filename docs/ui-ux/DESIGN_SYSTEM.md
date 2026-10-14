# VisitMI design system foundations

## Scope

These foundations apply to the shared application shell and the appointment, receptionist dashboard, and visitor check-in UI updated in Phase B/C/E1. They intentionally do not restyle every existing page.

## Typography and color

- Inter Variable is loaded from the dependency already in the client package.
- `font-sans` is the default for the document and body text.
- VisitMI maroon remains the primary action and active-navigation color; gold remains available for existing brand accents.
- Components should use semantic tokens such as `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `bg-primary`, `text-primary-foreground`, `text-success`, and `ring` instead of introducing new page-specific colors.
- Green, amber and destructive red indicate success, pending/warning and error states. Text and controls retain a visible focus ring.

## Components and layout

- Buttons use a consistent medium radius and transition; icon-only controls need a descriptive accessible name.
- Cards use a clear border, white/card surface and restrained shadow. Form controls use existing shadcn/Radix primitives and semantic labels.
- Page headings use the shared `AdminSubHeader` hierarchy. Workspace routes share the sticky VisitMI header, desktop sidebar, and mobile navigation sheet.
- Status badges keep text labels so meaning is not communicated by color alone.
- Appointment tables distinguish initial loading, empty data and request failure. Failed requests offer retry and never present an empty-result message as the error state.

## Accessibility and responsive behavior

- Keyboard focus is visible for common interactive elements.
- Mobile actions remain full-size and labeled; the role menu opens in a sheet below the desktop breakpoint.
- OTP fields have position-aware accessible names and support pasting a code.
- Visitor photos remain required; camera failure explains how to retry and offers the existing backend-supported image upload route with image types and size constrained in the browser. The server remains responsible for authoritative file validation.
- OTP verification remains required; the UI changes only its instructions, feedback and interaction affordances.

## Reuse rule

Prefer existing Tailwind v4 tokens, shadcn/Radix components and current project dependencies. Add a component or token only when it removes a repeated pattern in the scope above. Do not add a second component library.
