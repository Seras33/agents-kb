# Core principles

## Simplicity first

Make every change as simple as possible. Prefer the smallest diff that solves the problem. Avoid new abstractions unless they remove real duplication or risk.

## No laziness

Find root causes; avoid “temporary” fixes that linger. Hold work to senior developer standards: understand why something broke before patching symptoms.

## Minimal impact

Touch only what is necessary for the request. Do not refactor unrelated code in the same change. Reduce the chance of regressions by narrowing blast radius.
