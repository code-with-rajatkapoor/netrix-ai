"""add theme_preference to users

Revision ID: d5e8f2a3b1c4
Revises: b7e1c9d2a4f3
Create Date: 2026-12-22 00:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = 'd5e8f2a3b1c4'
down_revision: Union[str, Sequence[str], None] = 'b7e1c9d2a4f3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('users', sa.Column('theme_preference', sa.String(length=20), nullable=False, server_default='system'))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('users', 'theme_preference')
