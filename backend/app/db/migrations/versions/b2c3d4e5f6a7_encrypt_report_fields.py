"""widen encrypted scam_reports fields to Text for AES-256-GCM ciphertext

Revision ID: b2c3d4e5f6a7
Revises: a1b2c3d4e5f6
"""

import sqlalchemy as sa
from alembic import op

revision = "b2c3d4e5f6a7"
down_revision = "a1b2c3d4e5f6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.alter_column("scam_reports", "reporter_name", type_=sa.Text(), existing_type=sa.String(length=120))
    op.alter_column("scam_reports", "reporter_contact", type_=sa.Text(), existing_type=sa.String(length=200))
    op.alter_column("scam_reports", "suspect_identifier", type_=sa.Text(), existing_type=sa.String(length=200))


def downgrade() -> None:
    op.alter_column("scam_reports", "suspect_identifier", type_=sa.String(length=200), existing_type=sa.Text())
    op.alter_column("scam_reports", "reporter_contact", type_=sa.String(length=200), existing_type=sa.Text())
    op.alter_column("scam_reports", "reporter_name", type_=sa.String(length=120), existing_type=sa.Text())
