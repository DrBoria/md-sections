# Changelog

All notable changes to `@md-code/sections` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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
