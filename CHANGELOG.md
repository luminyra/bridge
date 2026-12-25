# Changelog

All notable changes to this project are documented in this file. The format
is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this
project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- One console for the services of the platform: a rail with a place for each, the pages of the one that is open beside it, and one picked app for all of them. The pages are those of the services' own consoles.
- A first page with a card of every service: a few figures and what waits for somebody.
- A page about one user, found by what they sign in with or by their ID, with what every service knows of them.
- One sign-in at ward for all services, and a second one, which asks nothing, for a service whose operators have an app of their own there.
- An nginx image that passes on the console API of each configured service, and nothing else of it.
- till's console, the first one embedded.
