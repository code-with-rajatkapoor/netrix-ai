"""add risk_snapshots table

Revision ID: b7e1c9d2a4f3
Revises: 3f7c2b1a9d4e
Create Date: 2026-12-17 00:10:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op
from app.models.database import GUID

# revision identifiers, used by Alembic.
revision: str = 'b7e1c9d2a4f3'
down_revision: Union[str, Sequence[str], None] = '3f7c2b1a9d4e'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'risk_snapshots',
        sa.Column('id', GUID(), nullable=False),
        sa.Column('network_id', GUID(), nullable=False),
        sa.Column('captured_at', sa.Float(), nullable=False),
        sa.Column('overall_risk_score', sa.Float(), nullable=False),
        sa.Column('network_security_health', sa.Float(), nullable=False),
        sa.Column('critical_risk_assets', sa.Integer(), nullable=False),
        sa.Column('high_risk_assets', sa.Integer(), nullable=False),
        sa.Column('total_assets', sa.Integer(), nullable=False),
        sa.Column('total_connections', sa.Integer(), nullable=False),
        sa.ForeignKeyConstraint(['network_id'], ['networks.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(
        op.f('ix_risk_snapshots_network_id'), 'risk_snapshots', ['network_id'], unique=False
    )
    op.create_index(
        op.f('ix_risk_snapshots_captured_at'), 'risk_snapshots', ['captured_at'], unique=False
    )


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_index(op.f('ix_risk_snapshots_captured_at'), table_name='risk_snapshots')
    op.drop_index(op.f('ix_risk_snapshots_network_id'), table_name='risk_snapshots')
    op.drop_table('risk_snapshots')
