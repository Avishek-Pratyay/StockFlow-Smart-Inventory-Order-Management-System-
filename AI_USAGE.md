# AI Usage

**Assistant used:** Claude (Anthropic).

**Extent of use:** Claude generated the initial version of the code, tests, documentation and
screenshots from the assessment PDF, tested it, and fixed the problems listed below.
Sections marked **TO COMPLETE** are for my own review work.

## 1. Prompts used

**1. Architecture and setup

I'm building "StockFlow", an inventory and order management system, using only HTML5, CSS3, vanilla JavaScript (ES modules) and LocalStorage. No frameworks. Modules: dashboard, products, inventory, orders, activity log. Propose a folder structure that separates business logic (no DOM access) from UI code, and a LocalStorage data model for products, orders, stock movements and activities. Explain your choices.

**2. Order business rules

Write vanilla JavaScript functions createOrder and updateOrderStatus with these rules: (1) creating an order reduces stock; (2) it is rejected if any item lacks stock, and no stock changes in that case; (3) cancelling restores stock; (4) cancelling twice must not restore stock twice; (5) a Completed order can never go back to Pending. Also handle the same product appearing on two lines of one order. Explain how each rule is enforced.

**3. Safe saving to LocalStorage

Design a LocalStorage persistence layer for an app where one action changes several things at once (order, product stock, stock history, activity log). How do I make sure a failure halfway never leaves half-saved data? Also handle corrupted JSON and a full storage quota.

**4. Testing

Write unit tests using Node's built-in test runner for my inventory and order logic. Cover: negative stock, insufficient stock, double cancellation, completed-to-pending, duplicate SKUs, and invalid prices or quantities. For each test, say which rule it protects.

**5. Code review

Review my vanilla JavaScript inventory app for bugs, security problems and edge cases: XSS from user input in innerHTML, CSV formula injection, stale forms overwriting newer data, floating-point errors in money totals, and race conditions between browser tabs. For each problem, show the failing scenario and a fix.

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

Made during testing and review:

- `updateProduct` now receives the stock value the form was opened with (see section 5).
- Status dropdowns in tables no longer stretch to full width.
- The "Actions" label no longer wraps in the mobile card layout.
- Added spacing above the "Items" heading in the order form.


-

## 4. How the code was tested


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
