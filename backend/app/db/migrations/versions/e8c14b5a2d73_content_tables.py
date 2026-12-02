"""content: items, audiences and translations with a review status

Revision ID: e8c14b5a2d73
Revises: d3b81a7f5c02
"""
import sqlalchemy as sa
from alembic import op

revision = "e8c14b5a2d73"
down_revision = "d3b81a7f5c02"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "content_items",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("kind", sa.String(length=20), nullable=False),
        sa.Column("slug", sa.String(length=100), nullable=False),
        sa.Column("topic", sa.String(length=50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint("kind IN ('lesson','scam','checklist','guide')", name="ck_content_items_kind"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("kind", "slug", name="uq_content_items_kind_slug"),
    )
    op.create_table(
        "content_audiences",
        sa.Column("content_id", sa.Uuid(), nullable=False),
        sa.Column("audience", sa.String(length=20), nullable=False),
        sa.CheckConstraint(
            "audience IN ('general','elderly','youth','parents','institutions')",
            name="ck_content_audiences_audience",
        ),
        sa.ForeignKeyConstraint(["content_id"], ["content_items.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("content_id", "audience"),
    )
    op.create_table(
        "content_translations",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("content_id", sa.Uuid(), nullable=False),
        sa.Column("language", sa.String(length=5), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column("summary", sa.String(length=500), nullable=False),
        sa.Column("body", sa.Text(), nullable=False),
        sa.Column("status", sa.String(length=12), server_default="draft", nullable=False),
        sa.Column("version", sa.Integer(), server_default="1", nullable=False),
        sa.Column("reviewed_by", sa.Uuid(), nullable=True),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.CheckConstraint(
            "status IN ('draft','in_review','published')", name="ck_content_translations_status"
        ),
        sa.CheckConstraint(
            "status <> 'published' OR (reviewed_by IS NOT NULL AND published_at IS NOT NULL)",
            name="ck_content_translations_reviewed",
        ),
        sa.ForeignKeyConstraint(["content_id"], ["content_items.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["reviewed_by"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("content_id", "language", name="uq_content_translations_content_language"),
    )
    op.create_index(
        "ix_content_translations_language_status", "content_translations", ["language", "status"]
    )


def downgrade() -> None:
    op.drop_index("ix_content_translations_language_status", table_name="content_translations")
    op.drop_table("content_translations")
    op.drop_table("content_audiences")
    op.drop_table("content_items")
