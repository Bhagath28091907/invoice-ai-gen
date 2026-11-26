## Keep Invoice Details After PDF Generation

### Goal
Generating an invoice PDF must not submit or reload the invoice page, so entered details remain available until the user explicitly clears them.

### Changes
- Prevent the Generate PDF button from submitting the surrounding invoice form.
- Keep entered customer, route, item, and note values after a successful download.
- Add a Clear action that asks before discarding the current draft, then resets fields and selections and restores one blank item with UOM `BOX`.
- Keep the existing invoice PDF layout, numbering, and saved invoice records unchanged.

### Technical Details
- Add a form-submit guard and explicit button types.
- Pass a clear callback into the invoice summary controls; use the form's reset API and reset local route/item state together.
- Prevent duplicate generation while a PDF is being created and show a clear in-progress state.

### Verification
- Generate a PDF from entered invoice details and confirm the download starts without navigating away or clearing the fields.
- Clear the draft and confirm editable fields reset, while the default item row uses `BOX`.
- Confirm the app build succeeds and the PDF layout remains unchanged.