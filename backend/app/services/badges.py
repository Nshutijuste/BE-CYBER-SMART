"""Compute subscriber learning badges from completed lesson slugs."""

from __future__ import annotations


def compute_badges(completed_slugs: list[str]) -> list[dict]:
    slug_set = set(completed_slugs)
    count = len(slug_set)
    return [
        {
            "id": "first_step",
            "name": "First Step",
            "description": "Completed your first cybersecurity lesson.",
            "earned": count >= 1,
        },
        {
            "id": "momo_defender",
            "name": "MoMo Defender",
            "description": "Completed Protect your mobile money PIN.",
            "earned": "protect-your-mobile-money-pin" in slug_set,
        },
        {
            "id": "scam_spotter",
            "name": "Scam Spotter",
            "description": "Completed 3 or more safety lessons.",
            "earned": count >= 3,
        },
        {
            "id": "cyber_guardian",
            "name": "Cyber Guardian",
            "description": "Completed 5 or more safety lessons.",
            "earned": count >= 5,
        },
    ]
