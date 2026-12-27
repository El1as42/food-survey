# Build our food order site

I'm organising a gathering of about 20 people and we're ordering from Arena, a pizza and döner place. Build a small website where everyone picks what they want to eat, and where I get all the picks merged into one order that I can read out or send to the restaurant. The merged order is the part that matters most. If it is wrong or confusing, somebody doesn't get dinner.

People open the site on their phone from a WhatsApp message, spend two minutes on it, and maybe come back once to change their mind. I am the only organiser. Everybody speaks German, so the whole site is in German with an informal "du".

## What is already in the repo

`food-menu/*.jpg` are seven photos of the printed card. They are the source of truth for the dishes and only there for you to look things up. Nothing from them goes on the site, neither the pages themselves nor parts of their pictures.

`food-menu/menu.json` holds the 142 dishes we offer, transcribed and checked against the photos. Use it as the menu data and don't retype anything. If a name, ingredient or price differs from the photo, the photo wins. Fix the file and tell me.

The photos show more than we offer. I left out all drinks, the pizza sizes Family and Party, and the two Wahlpizzas (107 and 108), which only exist in those sizes. Don't add them back.

What you need to know about that file:

- Prices are in cents. A dish has either `price` or `prices` by size. The only sizes are klein and groß, and salads 148 to 152 only come in groß.
- `name` is what the card prints, and it is often ambiguous. There are two Tonno pizzas, two Hamburgers, and Hawaii exists as döner, pizza, Auflauf and calzone. Pide, Lahmacun, baguettes and Pizzabrötchen mostly have no name at all. `order_name` is unique, so use that in the order, always together with the number.
- `options` points into `option_groups`: meat, sauces, sides, extra toppings and so on. These are what the restaurant would otherwise ask back about, so a dish can't be saved until its required choices are made.
- `vegetarian` is `marked` when the card itself calls the dish vegetarian. `by_ingredients` only means that no meat or fish is listed. Show both in a vegetarian filter, but word them differently, because the second one is not the restaurant's promise.
- `check` explains where the card is odd. Read all of these. The most important ones are 11, 20 and 28: they share their names with the vegetarian dishes 132, 137 and 141 but almost certainly contain meat. Make that impossible to miss when somebody picks one.
- `codes` are the printed additive and allergen codes, and they have gaps. Dish 64 has cream sauce but no milk code. So don't build an allergen filter and don't show allergens per dish. Just add one line telling people with an allergy to ask the restaurant directly.

## Ordering

- One order per person, with at most two items. Two of the same dish count as two items. Extra toppings don't count as items.
- An order can cost at most 20 €, extras included. Exactly 20 € is fine.
- Both limits are quiet. Don't mention them anywhere in advance: no hint, no counter like "1 von 2", no greyed out buttons, nothing in the WhatsApp message. Only when somebody tries to go over a limit do they get a short, friendly line at that spot, and their selection stays as it was. The server enforces both limits too. Keep the two numbers in one place in the code so I can change them.
- 142 dishes is a lot on a phone. People need to jump between categories and search by name, ingredient or number.
- Offer the usual wishes as things to tap, such as "ohne Zwiebeln", "ohne Tomaten" or "extra scharf", where they make sense for the dish. Add a short free text field for everything else.
- Pizzas can have extra toppings, priced by size. Pizza Wunsch (106) lets you pick one to three toppings, all included in its price. This maximum can be shown openly.
- Show the running total. After saving, show the person exactly what they ordered and let them change it. Saving again replaces the earlier order.
- Somebody can also say that they aren't eating, so I can tell them apart from people who haven't answered.
- An accidental reload must not lose a half finished selection.
- Guests only ever see their own order.

## Codes and login

I enter the names and the site creates one code per person. Six characters, random from a cryptographic source, without characters that look alike such as 0 and O or 1 and I.

The link is `https://<host>/#CODE`. The page reads the fragment, exchanges it for a session cookie and removes it from the address bar. Typing the code by hand also works, ignoring case and spaces. The link must keep working every time it is tapped. If a different code is opened on a phone that is already logged in, the new code wins, also when the page is still open in a tab. Slow down repeated wrong codes.

## My organiser page

A separate page such as `/orga`, protected by its own long secret stored as a Worker secret. The same fragment login should work there. I can:

- Add, rename and remove people, and give someone a new code.
- Send each person their link. One button opens WhatsApp with a finished message through `https://wa.me/?text=`, another one copies it. The `#` in the link has to be URL encoded there, or the code gets lost.
- See who has ordered, who isn't eating and who is still missing.
- Set the title and the deadline text that guests see.
- Close and reopen ordering. When it is closed the server refuses changes and guests see their order read only. Before closing, tell me who is still missing.
- See the merged order, and a second list called "Wer bekommt was" with each person, their dishes and what they owe. I use that one for handing out the food and collecting money.

## The merged order

Write this as one pure function in its own file, with tests. The rules:

1. Group by dish number and size. That gives one line with the total count.
2. Under it, list the variants. Two items are the same variant when meat, sauces, side, extras and wishes are the same, no matter in which order they were tapped. The variant counts always add up to the line above.
3. If all items in a group are the same variant, put everything on one line.
4. An item without any changes, next to others that have some, reads "wie auf der Karte".
5. Free text is merged only when it is the same after trimming, collapsing spaces and ignoring case. Otherwise it stays separate and word for word. Never guess that two wishes mean the same thing and never drop one. No language model here, since a wrong guess is a wrong meal.
6. Sort by dish number under the category headings, so the restaurant can follow along on its own card. Within a dish, the smaller size comes first. Variants are listed by count, largest first, and alphabetically when the count is the same.
7. No guest names in this version.
8. End with the number of items and the total price.

Example. These nine orders:

| Person | Order |
|---|---|
| Anna | 72 groß |
| Ben | 72 groß, 170 klein |
| Carla | 72 groß with extra Champignons |
| David | 72 klein |
| Eva | 3 with Kalb, sauces Knoblauch and Kräuter |
| Finn | 3 with Kalb, sauces Kräuter and Knoblauch, 170 klein |
| Greta | 3 with Geflügel, Kräuter, "ohne Zwiebeln" |
| Hannes | 132 with Kräuter |
| Ida | 3 with Geflügel, Kräuter, "Ohne  zwiebeln " |

become:

```
DÖNER
4x Nr. 3 Döner
   2x Geflügel, Kräuter, ohne Zwiebeln
   2x Kalb, Kräuter + Knoblauch

PIZZA
1x Nr. 72 Pizza Salami, klein
3x Nr. 72 Pizza Salami, groß
   2x wie auf der Karte
   1x extra Champignons

VEGETARISCH
1x Nr. 132 Halloumi Döner vegetarisch, Kräuter

FAST FOOD
2x Nr. 170 Pommes, klein

11 Teile, zusammen 75,50 €
```

I need it in three forms: on screen, large enough to read out over the phone, as plain text to copy into WhatsApp, and as a clean print page. WhatsApp doesn't use a fixed width font, so don't line things up with spaces.

Besides this example, test with many random orders that expanding the merged result gives back exactly the original items, that count and total match, and that the sequence of the orders makes no difference.

## Look

It should look and work like the ordering software of a real restaurant. People know that kind of app, so nobody should need an explanation.

- At the top the title of the evening and "Hallo Anna, was willst du essen?". Right below it the search and a bar with the categories. The bar stays visible and follows along while scrolling.
- Each dish is a row with its picture, number, name, ingredients, price and a button to add it. Dishes with two sizes show "ab 7,50 €".
- Tapping a dish opens a sheet from the bottom with the picture in large, then size, meat, sauces, toppings and wishes, and a button with the final price.
- A bar at the bottom shows the current order and its total, and opens the summary. On a laptop the order sits next to the menu instead.
- My organiser page looks like the order screen in a kitchen: compact, large numbers, no pictures.

Use a light background, so the food stands out, with the dark brown and the yellow of the printed card as the colours of the site. Yellow works as a surface with dark text on it, not as text on a light background. Text has to be readable and buttons easy to hit on a small phone.

Leave out everything that is only there because such apps usually have it: ratings, "Beliebt" labels, delivery times, payment, a hero section, gradients. Don't copy the brand of a known delivery service, and don't make it look like the restaurant's own official site.

## Pictures

Every dish gets a picture, and you draw all of them yourself as SVG in code. I really don't like the AI generated pictures on the printed card, so no image generator, no stock photos, no downloads, and nothing cropped or traced from the photos. The pictures should look like one illustrator drew them for this menu: clearly drawn food, not an imitation of a photo.

- One style for everything: the same angle, the same line and shadow treatment, one small set of colours. Slightly irregular shapes, so it looks drawn and not stamped.
- Pizzas are put together from their ingredients. Draw the base once and each topping once, then place the toppings that `menu.json` lists for that dish. Use the dish number as the seed, so every pizza looks different but always the same. "Schinken" and "Putenschinken", "Zwiebel" and "Zwiebeln", "Tomate" and "Tomaten" are the same topping.
- When somebody adds toppings or builds a Pizza Wunsch, the picture in the sheet changes with it.
- The other dishes get one base drawing per kind, such as Döner, Dürüm, plate, pasta, Auflauf, Calzone, Pide, salad, burger or Schnitzel. Add what sets the dish apart, such as pineapple, Halloumi, Falafel or fries.
- A picture never shows an ingredient the dish doesn't have. This matters most for the vegetarian dishes: 132 must not show meat, and 11 must.
- Start with three: Pizza Salami, a Döner and a salad. Get the style right on those before you draw the rest.
- Judge them by looking, not by reading the code. Put all 142 on one overview page, take a screenshot, and look at them in the size of the list and in the size of the sheet. If you can't tell what it is without the name, redraw it. A simple, clean drawing is better than a detailed one that went wrong.
- The menu still has to load and scroll smoothly on an older phone.

## Wording

It should feel like a friend made this for the evening. It should not read like generated text.

No semicolons and no dashes of any kind in text that people see. That covers the page title, error messages, the WhatsApp message, the copied order and the print page. Write "11 bis 21 Uhr", not a range with a dash. The menu data is already free of them. Code is of course exempt.

Write the way you would text a friend: short, concrete, no marketing tone, no emojis, no text that explains the obvious. For the tone:

- "Hallo Anna, was willst du essen?"
- "Ist notiert. Du kannst es noch ändern, bis wir bestellen."
- "Den Code kenne ich nicht. Schau nochmal in WhatsApp nach."
- "Mehr als zwei Sachen gehen leider nicht."
- "Damit wärst du über 20 €. Nimm lieber was Kleineres."
- "Die Bestellung ist raus. Das hier hast du genommen:"
- "Hi Anna, hier kannst du dir dein Essen aussuchen: LINK Falls der Link nicht geht, gib auf der Seite den Code K7M4TQ ein."

## Technical

- One Cloudflare Worker that serves the static files and the API, with D1 for people, orders and settings. TypeScript, few dependencies. This is small enough to work without a frontend framework.
- Check the current Cloudflare docs for the Worker config, static assets, D1 migrations and rate limiting. Don't rely on memory there.
- The server checks every order against `menu.json` (dish, size, required choices, allowed values, both limits) and calculates all prices itself.
- Replacing an order is atomic, and the database itself guarantees one order per person.
- Text typed by guests ends up on my organiser page. Always render it as text, never as HTML.
- Codes stay readable in the database, because I need to resend them. That is fine for this purpose.
- No analytics and no requests to other servers. Host fonts yourself.
- This machine is WSL2 without Node on the Linux side. The `npm` on the PATH is the Windows one under `/mnt/c` and will cause trouble. Install Node inside WSL for my user first, without sudo.

## Git

Commit in small, sensible steps and push each one straight to `main` on `origin`. No pull requests. The repo is private, but still keep real names, codes, secrets and `.dev.vars` out of it, and use only invented names in tests. Remove the `*.jpg:Zone.Identifier` files from the repo. They are Windows download leftovers, and the colon in the name breaks a checkout on Windows.

## When to ask me

You will need me for `wrangler login`, since that opens a browser. After that you may create the database and deploy to my account. The name of the Worker is visible in every link, so suggest a short one without a dash before the first deploy. At the same moment, show me the overview with all pictures, so I can say if I don't like the style. Decide everything else yourself and tell me at the end what you decided.

## Done when

- The tests pass, including the example above and both limits: a third item and 20,50 € are refused, exactly 20,00 € is accepted.
- You have gone through the whole flow in a real browser at phone width: create people, open a link, order, change the order, run into each limit, close ordering, read the merged order. Look at screenshots of each page and fix what looks off.
- You have looked at the picture of every dish and compared it with its ingredients.
- You have checked the visible text of all pages, the WhatsApp message and the copied order for semicolons and dashes.
- The site is live, and you have repeated the flow there with an invented person and removed that person afterwards.
- A short README tells me how to run it, deploy it, set the organiser secret and wipe all data after the event.

Finish with a short message: the address, how I get into the organiser page, what you decided on your own, and anything that doesn't work yet.
