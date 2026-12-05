# AI Usage

**Assistant used:** Claude (Anthropic).

**Extent of use:** Claude generated the initial version of the code, tests, documentation and
screenshots from the assessment PDF, tested it, and fixed the problems listed below.
Sections marked **TO COMPLETE** are for my own review work.

## 1. Prompts used

**Prompt actually used (with the assessment PDF attached):**

> act as a full stack developer intern position seeker and read the requirement file i attach in
> pdf and build the project fully with must following each and every requirements

**TO COMPLETE – at least four more.** The assessment asks for five meaningful prompts. Suggested
questions to run while studying the code; keep only the ones actually used and note the outcome.

| Suggested prompt (not yet run) | What I learned or changed |
|---|---|
| Explain how `store.transaction` keeps order creation atomic. What happens if it throws halfway? | |
| Walk through `updateOrderStatus` and show why stock cannot be restored twice. | |
| How does the `html` tagged template prevent XSS? Give an input that would break a naive version. | |
| Write a test for an edge case in `createOrder` that is not covered yet. | |
| Review `css/styles.css` for problems on a 320px wide screen. | |

## 2. Examples of AI-generated code used

All stock is changed through one function (`js/services/activity.js`):

```js
export function moveStock(state, product, change, reason, at = new Date()) {
  const next = product.stock + change;
  if (next < 0) {
    throw new Error(`Stock for ${product.name} cannot become negative.`);
  }
  product.stock = next;
  // ...records the movement in history
}
```

All-or-nothing saving (`js/core/store.js`):

```js
function transaction(mutate) {
  const draft = read();
  const result = mutate(draft); // if this throws, nothing is written
  write(draft);
  return result;
}
```

## 3. Modifications to AI-generated code

Made by the AI during its own testing and review:

- `updateProduct` now receives the stock value the form was opened with (see section 5).
- Status dropdowns in tables no longer stretch to full width.
- The "Actions" label no longer wraps in the mobile card layout.
- Added spacing above the "Items" heading in the order form.

**TO COMPLETE – my own modifications** (file, what changed, why):

-

## 4. How the code was tested

Run by the AI:

- `node --test`: 19 unit tests for the business rules, validation, analytics, CSV and storage.
- A temporary Playwright script in Chromium: 47 checks covering product, inventory and order
  flows, confirmations, persistence, tab sync, empty and error states, and horizontal overflow at
  1440px, 820px and 390px. The script is not part of the repository.
- Visual review of screenshots.

Not tested: Firefox, Safari, real phones, screen readers.

**TO COMPLETE – my own manual testing:**

- [ ] Order more than available stock: rejected, stock unchanged
- [ ] Cancel an order: stock restored once, no second cancel possible
- [ ] Complete an order: cannot return to Pending
- [ ] Remove more stock than exists: rejected
- [ ] Reload the page: data is still there
- [ ] Try it on a real phone and a second browser

## 5. An incorrect AI suggestion and how it was handled

The first version of `updateProduct` set stock to whatever the edit form contained:

```js
const stockChange = stock - product.stock;
```

If the form showed 5 and an order then reduced stock to 3 (for example in another tab), saving a
name change put stock back to 5, silently undoing the order's deduction. The existing tests passed
because none covered a stale form. It was found in code review, reproduced with a failing test,
and fixed: an untouched stock field now leaves stock alone, and a changed field is rejected if
stock has moved in the meantime.
