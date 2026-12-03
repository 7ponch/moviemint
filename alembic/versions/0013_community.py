"""user follows, review likes/comments/spoilers, reports, diary, collections, translations

Revision ID: 0013
Revises: 0012
Create Date: 2026-12-03 12:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = '0013'
down_revision: Union[str, Sequence[str], None] = '0012'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'collections',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('tmdb_id', sa.Integer(), nullable=False, unique=True),
        sa.Column('name', sa.String(200), nullable=False),
        sa.Column('overview', sa.String(2000), nullable=False, server_default=''),
        sa.Column('poster_url', sa.String(500)),
        sa.Column('backdrop_url', sa.String(500)),
        sa.Column('translations', postgresql.JSONB(), nullable=False, server_default='{}'),
    )
    op.add_column('movies', sa.Column('runtime', sa.Integer()))
    op.add_column('movies', sa.Column('collection_id', sa.Integer(), sa.ForeignKey('collections.id', ondelete='SET NULL')))
    op.create_index('ix_movies_collection_id', 'movies', ['collection_id'])
    op.add_column('movies', sa.Column('similar_tmdb_ids', postgresql.JSONB(), nullable=False, server_default='[]'))
    op.add_column('movies', sa.Column('translations', postgresql.JSONB(), nullable=False, server_default='{}'))

    op.add_column('reviews', sa.Column('has_spoiler', sa.Boolean(), nullable=False, server_default='false'))
    op.add_column('reviews', sa.Column('hidden_at', sa.DateTime(timezone=True)))

    op.create_table(
        'user_follows',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('follower_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('followee_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('follower_id', 'followee_id', name='uq_user_follows_pair'),
        sa.CheckConstraint('follower_id <> followee_id', name='ck_user_follows_not_self'),
    )
    op.create_index('ix_user_follows_follower_id', 'user_follows', ['follower_id'])
    op.create_index('ix_user_follows_followee_id', 'user_follows', ['followee_id'])

    op.create_table(
        'review_likes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('review_id', sa.Integer(), sa.ForeignKey('reviews.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('review_id', 'user_id', name='uq_review_likes_pair'),
    )
    op.create_index('ix_review_likes_review_id', 'review_likes', ['review_id'])
    op.create_index('ix_review_likes_user_id', 'review_likes', ['user_id'])

    op.create_table(
        'review_comments',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('review_id', sa.Integer(), sa.ForeignKey('reviews.id', ondelete='CASCADE'), nullable=False),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('text', sa.String(500), nullable=False),
        sa.Column('hidden_at', sa.DateTime(timezone=True)),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index('ix_review_comments_review_id', 'review_comments', ['review_id'])
    op.create_index('ix_review_comments_user_id', 'review_comments', ['user_id'])

    op.create_table(
        'reports',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('reporter_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('target_kind', sa.String(10), nullable=False),
        sa.Column('target_id', sa.Integer(), nullable=False),
        sa.Column('reason', sa.String(20), nullable=False),
        sa.Column('note', sa.String(300), nullable=False, server_default=''),
        sa.Column('status', sa.String(10), nullable=False, server_default='open'),
        sa.Column('action', sa.String(30)),
        sa.Column('resolved_by', sa.Integer(), sa.ForeignKey('users.id', ondelete='SET NULL')),
        sa.Column('resolved_at', sa.DateTime(timezone=True)),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.UniqueConstraint('reporter_id', 'target_kind', 'target_id', name='uq_reports_once_per_target'),
        sa.CheckConstraint("target_kind IN ('review', 'comment', 'user')", name='ck_reports_target_kind'),
        sa.CheckConstraint("status IN ('open', 'resolved', 'dismissed')", name='ck_reports_status'),
    )
    op.create_index('ix_reports_status_created', 'reports', ['status', 'created_at'])

    op.create_table(
        'diary_entries',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('movie_id', sa.Integer(), sa.ForeignKey('movies.id', ondelete='CASCADE'), nullable=False),
        sa.Column('watched_on', sa.Date(), nullable=False),
        sa.Column('rating', sa.Integer()),
        sa.Column('rewatch', sa.Boolean(), nullable=False, server_default='false'),
        sa.Column('note', sa.String(500), nullable=False, server_default=''),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint('rating IS NULL OR rating BETWEEN 1 AND 10', name='ck_diary_rating'),
    )
    op.create_index('ix_diary_user_watched_on', 'diary_entries', ['user_id', 'watched_on'])
    op.create_index('ix_diary_entries_movie_id', 'diary_entries', ['movie_id'])


def downgrade() -> None:
    op.drop_table('diary_entries')
    op.drop_table('reports')
    op.drop_table('review_comments')
    op.drop_table('review_likes')
    op.drop_table('user_follows')
    op.drop_column('reviews', 'hidden_at')
    op.drop_column('reviews', 'has_spoiler')
    op.drop_column('movies', 'translations')
    op.drop_column('movies', 'similar_tmdb_ids')
    op.drop_index('ix_movies_collection_id', 'movies')
    op.drop_column('movies', 'collection_id')
    op.drop_column('movies', 'runtime')
    op.drop_table('collections')
