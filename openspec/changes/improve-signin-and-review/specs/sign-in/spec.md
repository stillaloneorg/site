## MODIFIED Requirements

### Requirement: Sign-in pages use a narrow column
Every page of the sign-in flow (sign-in and its refusals, "Check your email", the link's confirmation, the handle and Terms page for a new account and for changed Terms, the failed GitHub sign-up, and "Sign out everywhere") SHALL show its heading and what it is for on one side and one card holding the page's action on the other, in one column at 820 px and below, with at most one primary button; a page whose next step is elsewhere, as "Check your email", SHALL have none. The sign-in page SHALL say that the archive is open to everyone and what an account is for. The handle and Terms page SHALL NOT show the email address. The Terms SHALL be one component with the same text on the handle and Terms page and on `/terms`; a label beside a sentence SHALL be drawn by the stylesheet and SHALL NOT be part of the Terms. The layout's rules SHALL live in their own stylesheet under a versioned path, linked only by these pages, and every page SHALL work without scripts. Every other page built with the accounts `page()` helper SHALL keep its content and its error notice in the site stylesheet's form column, at most 34rem wide plus the gutters; a page that holds a table SHALL keep the full width.

#### Scenario: Pages of the sign-in flow use the accounts layout
- **WHEN** `/sign-in` is opened, and opened again after an expired link
- **THEN** its content is inside an element with the classes `wrap acct`, with the error notice first on the second page
- **AND** the page links the versioned accounts stylesheet

#### Scenario: Sign-up and the public page show the same Terms
- **GIVEN** a pending sign-up
- **WHEN** its handle and Terms page and `/terms` are opened
- **THEN** the text of the Terms section is the same on both, with the version in its heading, and the sign-up page links `/terms`
