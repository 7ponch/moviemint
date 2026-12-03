"""levels: users.xp, xp_events ledger (backfilled), movie_suggestions

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-01 14:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0005'
down_revision: Union[str, Sequence[str], None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _amount(base):
    # The section a movie had when each action happened is unknown, so history is paid at the base rate.
    return str(base)


def upgrade() -> None:
    op.add_column('users', sa.Column('xp', sa.Integer(), server_default='0', nullable=False))
    op.create_table('xp_events',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('kind', sa.String(length=30), nullable=False),
        sa.Column('ref_id', sa.Integer(), nullable=False),
        sa.Column('amount', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'kind', 'ref_id', name='uq_xp_events_user_kind_ref'),
    )
    op.create_index(op.f('ix_xp_events_user_id'), 'xp_events', ['user_id'], unique=False)
    op.create_table('movie_suggestions',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('tmdb_id', sa.Integer(), nullable=True),
        sa.Column('title', sa.String(length=100), nullable=False),
        sa.Column('year', sa.Integer(), nullable=True),
        sa.Column('note', sa.String(length=500), server_default='', nullable=False),
        sa.Column('status', sa.String(length=10), server_default='pending', nullable=False),
        sa.Column('movie_id', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("status IN ('pending', 'approved', 'rejected')", name='ck_movie_suggestions_status'),
        sa.ForeignKeyConstraint(['movie_id'], ['movies.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_movie_suggestions_user_id'), 'movie_suggestions', ['user_id'], unique=False)

    op.execute(f"""
        INSERT INTO xp_events (user_id, kind, ref_id, amount, created_at)
        SELECT w.user_id, 'watched', w.movie_id, {_amount(10)}, w.created_at
        FROM watchlist_items w JOIN movies m ON m.id = w.movie_id
        WHERE w.status = 'watched'
    """)
    op.execute(f"""
        INSERT INTO xp_events (user_id, kind, ref_id, amount, created_at)
        SELECT r.user_id, 'review', r.movie_id, {_amount(20)}, r.created_at
        FROM reviews r JOIN movies m ON m.id = r.movie_id
    """)
    op.execute(f"""
        INSERT INTO xp_events (user_id, kind, ref_id, amount, created_at)
        SELECT r.user_id, 'long_review', r.movie_id, {_amount(10)}, r.created_at
        FROM reviews r JOIN movies m ON m.id = r.movie_id
        WHERE length(regexp_replace(r.text, '^[ \t\n\r\f\v]+|[ \t\n\r\f\v]+$', '', 'g')) >= 200
    """)
    op.execute(f"""
        INSERT INTO xp_events (user_id, kind, ref_id, amount, created_at)
        SELECT DISTINCT ON (r.movie_id) r.user_id, 'first_review', r.movie_id, {_amount(15)}, r.created_at
        FROM reviews r JOIN movies m ON m.id = r.movie_id
        ORDER BY r.movie_id, r.created_at, r.id
    """)
    op.execute("""
        UPDATE users SET xp = COALESCE((SELECT SUM(amount) FROM xp_events e WHERE e.user_id = users.id), 0)
    """)


def downgrade() -> None:
    op.drop_index(op.f('ix_movie_suggestions_user_id'), table_name='movie_suggestions')
    op.drop_table('movie_suggestions')
    op.drop_index(op.f('ix_xp_events_user_id'), table_name='xp_events')
    op.drop_table('xp_events')
    op.drop_column('users', 'xp')
