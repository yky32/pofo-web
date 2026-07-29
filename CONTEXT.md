# Pofo

Client delivery for wedding and pre-wedding photographers: upload finished photos, share a private gallery, collect client picks, export, optionally publish to a portfolio.

## Language

**Project**:
One client job (wedding, pre-wedding, or other shoot). Lifecycle moves draft → shared → proofing → final → archived.
_Avoid_: Gallery (UI routes may still say galleries; the domain term is Project)

**Shot**:
One logical photo. May be JPEG-only, RAW-only, or paired JPEG+RAW under a single Shot.
_Avoid_: Photo asset, file, image row

**Container**:
A free-named group of Shots inside a Project (e.g. Main Gallery, Raw Files).
_Avoid_: Album, folder (as a product term)

**Share link**:
Capability-based private access to a Project for a client (`/g/{token}`), with optional password, expiry, and original-download window.
_Avoid_: Gallery URL, invite

**Proofing**:
The client selection process. Hearts stay local until “I’m done selecting” syncs the set once.
_Avoid_: Selection session (unless talking about stored `shot_selections` rows)

**Selection**:
A Shot the client marked as a favorite for a given Share link.
_Avoid_: Heart (UI only), pick (informal)

**Portfolio**:
Published Shots on a public studio page (`/s/{slug}`).
_Avoid_: Website, brand site

**Studio**:
The photographer’s public brand identity (profile slug / studio name), not a billing seat.
_Avoid_: Account (prefer Profile for the signed-in user)

**Profile**:
The signed-in photographer user record (plans, slug, providers).
_Avoid_: Account, user (except Auth user id)

**Team**:
A studio workspace that can own Projects (`owner_type = team`). Invite UI may lag the schema.
_Avoid_: Organization, company (unless talking about legal entity)
