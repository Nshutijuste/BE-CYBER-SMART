"""scam_reports table for anonymous or named incident reports

Revision ID: a1b2c3d4e5f6
Revises: f4a9c2e1b801
"""

import sqlalchemy as sa
from alembic import op

revision = "a1b2c3d4e5f6"
down_revision = "f4a9c2e1b801"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "scam_reports",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("reference_code", sa.String(length=20), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=True),
        sa.Column("is_anonymous", sa.Boolean(), nullable=False),
        sa.Column("reporter_name", sa.String(length=120), nullable=True),
        sa.Column("reporter_contact", sa.String(length=200), nullable=True),
        sa.Column("category", sa.String(length=40), nullable=False),
        sa.Column("channel", sa.String(length=40), nullable=False),
        sa.Column("suspect_identifier", sa.String(length=200), nullable=True),
        sa.Column("amount_lost_rwf", sa.Integer(), nullable=True),
        sa.Column("summary", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_scam_reports_reference_code", "scam_reports", ["reference_code"], unique=True)
    op.create_index("ix_scam_reports_status_created", "scam_reports", ["status", "created_at"], unique=False)
    op.create_index("ix_scam_reports_user_id", "scam_reports", ["user_id"], unique=False)


def downgrade() -> None:
    op.drop_index("ix_scam_reports_user_id", table_name="scam_reports")
    op.drop_index("ix_scam_reports_status_created", table_name="scam_reports")
    op.drop_index("ix_scam_reports_reference_code", table_name="scam_reports")
    op.drop_table("scam_reports")
