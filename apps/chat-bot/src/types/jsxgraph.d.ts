// Augments the global `JXG` namespace that the bundled typings re-export via `export = JXG`;
// `skipLibCheck` is required for this project (the package's own `src/index.d.ts` has an unrelated error).
declare namespace JXG {
  interface View3D {
    // Unlike `Board.create`, the bundled typings only overload `View3D.create` for literal
    // element type strings, so a runtime `type: string` never matches. This mirrors the
    // generic fallback overload `Board.create` already ships with.
    create(
      elementType: string,
      parents: unknown[],
      attributes?: Record<string, unknown>,
    ): GeometryElement | Composition | GeometryElement[];
    // Missing from the bundled typings: the view's rotation sliders.
    az_slide?: Slider;
    el_slide?: Slider;
    bank_slide?: Slider;
  }
}
