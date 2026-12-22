# Changelog

All notable changes to `@md-code/sections` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.0.7] - 2026-12-22

### Changed

- Dependency `@md-code/components` `^0.0.6` (Next.js and recharts security updates), `@md-code/utils` `^0.0.5`, `@md-code/styles` `^0.0.3`.

## [0.0.6] - 2026-12-22

### Fixed

- ConnectionsGraph: forbidden-pair cross markers are shifted off the box edge so the whole cross is visible.

### Changed

- `@md-code/components` `^0.0.5`, `@md-code/utils` `^0.0.5`, `@md-code/styles` `^0.0.3`.

## [0.0.5] - 2026-12-06

### Changed

- `@md-code/components` `^0.0.4`, `@md-code/utils` `^0.0.4`, `@md-code/styles` `^0.0.2`.

## [0.0.4] - 2026-11-29

### Fixed

- ConnectionsGraph: a drawing opens at 100 % and centred whenever its content fits the
  panel. The opening scale used the full canvas width, which includes a margin reserved
  for ribbons on both sides; a three-column graph therefore opened at 82 % with a third
  of the panel empty. The canvas and the layout are unchanged; only the opening view
  (`board/open-view.ts`, `board/useZoomPan.ts`) reads the content span (`Graph.content`).
  A drawing wider than the panel still fits by width and scrolls vertically.
- `@md-code/utils` `^0.0.3`.
## [0.0.3] - 2026-11-29

### Fixed

- ConnectionsGraph: the columns are numbered from 0 and no index nobody sits in is
  kept, so the canvas is the content plus its two margins. A consumer that numbers
  its layers from 1 (the report's `column` hint: 1, 2) no longer pays for an empty
  strip in front of the first column — the drawing opened at 82% to fit air, with
  the content off-centre, instead of at 100% centred.

## [0.0.1] - 2026-11-24

### Added

- Initial public release under the `@md-code` scope.
