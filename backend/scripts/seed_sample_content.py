"""Add one sample lesson in English, French and Kinyarwanda, so there is something to look at.

Run from backend/ with (.venv) active and the database up:
    Linux / Git Bash:  PYTHONPATH=. python scripts/seed_sample_content.py
    PowerShell:        $env:PYTHONPATH="."; python scripts/seed_sample_content.py

Everything starts as a draft. To publish the English and French text as well, name an
existing account as the reviewer:
    PYTHONPATH=. python scripts/seed_sample_content.py --reviewer you@example.com
The Kinyarwanda text always stays "in review" until a speaker has checked it.
"""

import sys
from datetime import UTC, datetime

from sqlalchemy import select

from app.db.models import ContentAudience, ContentItem, ContentTranslation, User
from app.db.session import SessionLocal

SLUG = "never-share-your-one-time-code"

EN_BODY = """## What is a one-time code?
A short number, often 4 to 6 digits, sent to your phone or email when you log in or pay.

## The rule
Never tell it to anyone. Not to a caller, not to a message, and not even to someone who says they work for your bank.

## Why scammers ask for it
They already have your password or card. The code is the last lock. If you give it, they open the door.

## What to do
- Hang up or stop replying.
- Call your bank on the number printed on your card.
- If you shared a code, change your password and tell your bank at once.
"""

FR_BODY = """## Qu'est-ce qu'un code à usage unique ?
Un court nombre, souvent de 4 à 6 chiffres, envoyé sur votre téléphone ou votre e-mail quand vous vous connectez ou payez.

## La règle
Ne le dites à personne. Ni à quelqu'un qui appelle, ni dans un message, ni même à une personne qui dit travailler pour votre banque.

## Pourquoi les escrocs le demandent
Ils ont déjà votre mot de passe ou votre carte. Le code est la dernière serrure. Si vous le donnez, ils ouvrent la porte.

## Que faire
- Raccrochez ou arrêtez de répondre.
- Appelez votre banque au numéro imprimé sur votre carte.
- Si vous avez donné un code, changez votre mot de passe et prévenez votre banque tout de suite.
"""

RW_BODY = """## Kode y'inshuro imwe ni iki?
Ni umubare mugufi, akenshi imibare 4 kugeza kuri 6, woherezwa kuri telefoni cyangwa imeri yawe iyo winjira cyangwa wishyura.

## Itegeko
Ntuzigere uyibwira undi muntu. Si uwaguhamagaye, si ubutumwa, ndetse n'uvuga ko akora muri banki yawe.

## Impamvu abajura bayisaba
Bamaze kubona ijambo ryawe ry'ibanga cyangwa karita yawe. Kode ni yo gifunga cya nyuma. Uyibahaye, bakingura urugi.

## Icyo gukora
- Uzimye telefoni cyangwa uhagarike gusubiza.
- Hamagara banki yawe kuri nimero iri ku ikarita yawe.
- Niba warasangije kode, hindura ijambo ry'ibanga uhite ubimenyesha banki yawe.
"""

TEXTS = {
    "en": (
        "Never share your one-time code",
        "A one-time code is a key to your account. Real banks and companies never ask for it.",
        EN_BODY,
    ),
    "fr": (
        "Ne partagez jamais votre code à usage unique",
        "Un code à usage unique est une clé de votre compte. Les vraies banques et entreprises ne le demandent jamais.",
        FR_BODY,
    ),
    "rw": (
        "Ntuzigere usangira kode y'inshuro imwe",
        "Kode y'inshuro imwe ni urufunguzo rwa konti yawe. Banki n'ibigo nyakuri ntibigusaba kode yawe.",
        RW_BODY,
    ),
}


def main() -> int:
    reviewer_email = sys.argv[sys.argv.index("--reviewer") + 1] if "--reviewer" in sys.argv else None
    with SessionLocal() as db:
        if db.scalar(select(ContentItem).where(ContentItem.kind == "lesson", ContentItem.slug == SLUG)):
            print("The sample lesson is already there. Nothing to do.")
            return 0
        reviewer_id = None
        if reviewer_email:
            reviewer_id = db.scalar(select(User.id).where(User.email == reviewer_email.lower()))
            if reviewer_id is None:
                print(f"No account with the email {reviewer_email}.")
                return 1

        now = datetime.now(UTC)
        translations = []
        for language, (title, summary, body) in TEXTS.items():
            published = reviewer_id is not None and language != "rw"
            translations.append(
                ContentTranslation(
                    language=language,
                    title=title,
                    summary=summary,
                    body=body,
                    status="published" if published else ("in_review" if language == "rw" else "draft"),
                    reviewed_by=reviewer_id if published else None,
                    published_at=now if published else None,
                )
            )
        db.add(
            ContentItem(
                kind="lesson",
                slug=SLUG,
                topic="accounts",
                audiences=[ContentAudience(audience=a) for a in ("general", "elderly", "youth")],
                translations=translations,
            )
        )
        db.commit()
    print("Added the sample lesson in English, French and Kinyarwanda.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
