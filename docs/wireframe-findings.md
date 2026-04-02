# Wireframe Findings

## Review Method

Reviewed the wireframes in a browser as if using the product for the first time and returning to it throughout a day. The focus was:

- navigation clarity
- emotional tone
- cognitive load
- artifact discoverability
- whether the copy suggests a real product story rather than a concept presentation

## Iteration 1 Findings

### 1. The visual mood is strong, but the top of the page still behaves like a presentation

The large editorial heading works as a mood-setting artifact, but it is not what a real user needs once the product exists. A user opening the app wants orientation, not a manifesto.

Implication:

- the actual app home should likely have a smaller top area
- the primary input should sit even closer to the top of the viewport
- copy should shift from brand statement to situational orientation

### 2. The home screen is better, but still not fully singular in purpose

The primary idea is correct: one large input plus one likely ritual button. But the right rail still competes visually with the input. It behaves like a secondary dashboard.

Implication:

- navigation should probably move into a lighter top-level nav rather than a side rail
- the capture surface should own more of the screen
- secondary destinations should feel available, not demanding

### 3. Counts and queue language are stressful even when removed from copy

The current version removed explicit stress counts, which helped. The remaining issue is structural: any element that feels like a queue of work on the landing screen will increase pressure.

Implication:

- avoid stack-like cards on home
- prefer simple routes like `Today`, `Review`, `History`
- keep state previews minimal and emotionally neutral

### 4. `Today` is not yet visible as a first-class carried artifact

The current navigation allows access to `Today`, but the information architecture does not yet make it feel like the canonical checklist artifact the user returns to.

Implication:

- `Today` should be a first-class nav destination
- likely the default secondary screen to open after planning
- copy should emphasize that it is the checklist for the day, not just another view

### 5. The planning screen is materially better than the home screen

The structured planning output has good hierarchy: inputs on one side, synthesized judgment in the middle, concrete commitments below. This is closer to a usable product state.

Implication:

- the planning screen can be the structural template for other dense states
- keep information grouped by decision purpose, not by data source alone

### 6. The review screen has the right logic

The review/commit state works because it tells a coherent story:

- what happened
- what changed
- what the user can do next

Implication:

- this is the strongest interaction model in the set
- preserve summary-first, diff-second
- keep commit/discard language plain and low-drama

### 7. The mobile frames are directionally correct, but the first one is the most convincing

The quick capture mobile frame feels natural. The other two are useful conceptually, but they still read slightly like “example states” rather than a true mobile product.

Implication:

- mobile should prioritize capture, quick planning access, and lightweight review
- avoid overfilling mobile with too many conceptual cards

### 8. The copy is mostly on the right track, but needs less explanation and more orientation

Some lines still explain the philosophy of the product instead of acting like product copy.

Implication:

- the app should talk like a collaborator, not a manifesto
- the wireframes should use copy that helps the user move, not copy that explains the design intention

## Design Direction After Iteration 1

### Home

- reduce hero/presentation framing
- let input dominate
- move `Today`, `Review`, `History` to lighter navigation
- one primary ritual button only

### Dense States

- keep the current planning layout as the reference pattern
- maintain review as summary-first, diff-optional
- use clearer titles and stronger artifact hierarchy

### Overall

- treat the product as something someone returns to many times a day
- reduce any element that feels like a performance review
- preserve warmth without making the interface vague

## Iteration 2 Findings

### 1. Removing the side rail materially improved the home screen

The home screen now feels more like a place to begin and less like a place to inspect. This is a strong improvement.

Implication:

- keep the landing screen singular
- resist adding preview cards back in unless they are absolutely necessary

### 2. Top-level navigation is now carrying the right story

`Capture`, `Today`, `Review`, and `History` reads like a coherent product model:

- speak
- carry the checklist
- inspect changes
- reflect over time

Implication:

- this should likely be the core navigation model in the real product

### 3. The primary CTA now feels contextual rather than demanding

`Plan today` works much better than a general “send” action. It gives the screen a likely next move without implying backlog pressure.

Implication:

- the primary CTA should remain ritual-shaped and context-sensitive

### 4. The main remaining clarity problem is naming

The dense planning screen is really the `Today` artifact. Calling it “Planning State” weakens the navigation story because the user thinks in terms of “Today,” not in terms of “states.”

Implication:

- rename that screen to `Today`
- make sure the copy reinforces that it is the carried checklist artifact

### 5. The wireframe document itself still has presentation framing above the app frames

This is acceptable in a design document, but it should not be confused with product UI.

Implication:

- if moving from wireframes to prototype, remove the manifesto-like top framing and start directly inside the app shell

## Direction After Iteration 2

- Keep the home screen sparse and singular
- Keep top-level nav explicit and low-stress
- Treat `Today` as the canonical structured artifact
- Treat `Review` as a trust surface, not an alert surface
- Reserve history for deliberate reflection, not ambient pressure

## Iteration 3 Findings

### 1. The app shell is now much healthier than the document shell

The internal screens are getting closer to product quality, but the wireframe document still opens with a large editorial heading that would not exist in the real app. This creates some visual confusion during review because the strongest hierarchy on the page is still the presentation layer, not the product layer.

Implication:

- reduce the design-document framing
- let the app screens occupy more of the visual and cognitive emphasis

### 2. `Today` is correctly named now, but it still reads slightly like a planning report

The title change helped. The remaining issue is that the `Today` screen still emphasizes explanatory inputs nearly as much as the checklist itself. A real user is likely opening `Today` to see what they are carrying, not to study the planning process every time.

Implication:

- make the commitments more dominant
- demote supporting inputs and reasoning
- treat the checklist as the central object

### 3. Home is calmer, but still slightly too composed

The home screen now has the right information model, but the visual treatment still feels a bit too ceremonious for a default landing screen that should support frequent, casual use.

Implication:

- reduce ornament and explanatory copy on the home screen
- keep the input box large, but make the surrounding shell even quieter

### 4. The navigation story is now coherent

This part is working:

- `Capture` for intake
- `Today` for carrying the day
- `Review` for trust and commit
- `History` for reflection

Implication:

- preserve this structure
- avoid adding more top-level destinations unless absolutely necessary

## Direction After Iteration 3

- make the wireframe document less presentation-like
- make `Today` more checklist-forward
- keep `Capture` as the quiet default
- preserve the current top-level navigation model

## Iteration 4 Findings

### 1. `Today` is now much closer to the right object

Turning the main body of `Today` into a checklist rather than two equal commitment cards was the right move. It now feels like something a person would actually carry and glance at repeatedly.

Implication:

- keep the checklist shape
- avoid turning `Today` back into a planning explanation surface

### 2. The home screen is now directionally right

It feels calmer and more product-like. The remaining tension is that the top-right nav plus date still takes slightly too much emphasis relative to the input, but this is now a refinement issue rather than a structural issue.

Implication:

- preserve the current information architecture
- keep polishing visual emphasis rather than changing the model again

### 3. The document still contains some wireframe framing that would disappear in product

This is fine for internal review, but should not be mistaken for app UI.

Implication:

- if converting to prototype, remove the top explanatory framing entirely

## Direction After Iteration 4

- keep `Capture` sparse
- keep `Today` checklist-forward
- keep `Review` summary-first
- move from wireframe composition toward actual prototype implementation soon

## Iterations 5-9 Summary

Five additional focused reps were used to hillclimb narrower issues rather than change the overall model.

### Rep 5: Reduce document framing and top-bar weight

Result:

- the wireframe document feels less like a hero page and more like a product review surface
- the app shell now competes less with the explanatory framing

### Rep 6: Improve home input emphasis and CTA hierarchy

Result:

- the home screen now presents two clearer action paths:
  - just capture
  - begin the likely ritual
- the primary ritual CTA feels contextual rather than coercive

### Rep 7: Improve `Today` scanability

Result:

- `Today` now reads much more like a carried checklist
- commitment types such as primary, optional, and not-today are easier to distinguish quickly

### Rep 8: Improve `Review` clarity

Result:

- `Review` now tells a better trust story:
  - what changed
  - why it is sensible
  - exact diff only if wanted
- the screen feels less like a technical patch viewer

### Rep 9: Tighten mobile touchpoints

Result:

- the mobile frames now feel more action-oriented and less explanatory
- they behave more like actual quick interactions than concept cards

## Final Assessment

The wireframes are now substantially closer to the intended product behavior:

- home is quiet and input-first
- `Today` is clearly the carried artifact
- `Review` is trust-oriented rather than stress-oriented
- mobile feels lighter and more plausible

The remaining gaps are less about wireframing and more about prototyping:

- final shell proportions
- exact copy rhythm in a live interface
- interaction timing
- focus states and keyboard flow

At this point, the highest-value next step is to stop abstracting and build a real interactive shell for:

- `Capture`
- `Today`
- `Review`
