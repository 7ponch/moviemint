"""people: biography, dates, popularity, translations; credits: writer, composer, cinematographer roles

Revision ID: 0017
Revises: 0016
Create Date: 2026-12-07 18:00:00

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision: str = '0017'
down_revision: Union[str, Sequence[str], None] = '0016'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('people', sa.Column('biography', sa.Text(), server_default='', nullable=False))
    op.add_column('people', sa.Column('birthday', sa.Date(), nullable=True))
    op.add_column('people', sa.Column('deathday', sa.Date(), nullable=True))
    op.add_column('people', sa.Column('place_of_birth', sa.String(length=200), server_default='', nullable=False))
    op.add_column('people', sa.Column('popularity', sa.Float(), nullable=True))
    op.add_column('people', sa.Column('translations', postgresql.JSONB(astext_type=sa.Text()), server_default='{}', nullable=False))
    op.add_column('people', sa.Column('details_fetched_at', sa.DateTime(timezone=True), nullable=True))
    op.drop_constraint('ck_credits_role', 'credits', type_='check')
    op.create_check_constraint(
        'ck_credits_role', 'credits', "role IN ('actor', 'director', 'writer', 'composer', 'cinematographer')")


def downgrade() -> None:
    op.execute("DELETE FROM credits WHERE role NOT IN ('actor', 'director')")
    op.drop_constraint('ck_credits_role', 'credits', type_='check')
    op.create_check_constraint('ck_credits_role', 'credits', "role IN ('actor', 'director')")
    for column in ('details_fetched_at', 'translations', 'popularity', 'place_of_birth', 'deathday', 'birthday', 'biography'):
        op.drop_column('people', column)
