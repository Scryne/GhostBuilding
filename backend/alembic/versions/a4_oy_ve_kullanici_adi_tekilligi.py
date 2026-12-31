"""Oy ve kullanıcı adı tekilliği, mesafe sorgusu için coğrafya indeksi, eski yorumlar

- ``verifications (anomaly_id, user_id)`` tekil: eşzamanlı iki istek iki oy yazabiliyordu.
  Var olan kopyalardan en yenisi kalır.
- ``lower(username)`` tekil: "Ayse" ile "ayse" iki ayrı hesap olabiliyordu. Çakışanlardan en eskisi
  adını korur, diğerlerine kimliğinden kısa bir ek gelir (giriş e-postayla yapılır, etkilenmez).
- ``(geom::geography)`` GiST: yakınlık sorguları coğrafya türüyle yapılıyor, geometri indeksi
  bu sorgularda hiç kullanılmıyordu.
- ``users.verified_count`` oylardan geriye doldurulur (hiç artırılmıyordu).
- Yorumlar eskiden HTML kaçışıyla saklanıyordu ("&#x27;"); düz metne çevrilir.

Revision ID: a4
Revises: a3
Create Date: 2026-12-31

"""
import html
from typing import Sequence, Union

import sqlalchemy as sa

from alembic import op

revision: str = "a4"
down_revision: Union[str, None] = "a3"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute("""
        DELETE FROM verifications v USING (
            SELECT id, row_number() OVER (
                PARTITION BY anomaly_id, user_id ORDER BY created_at DESC NULLS LAST, id DESC
            ) AS n FROM verifications
        ) d WHERE v.id = d.id AND d.n > 1
    """)
    op.create_unique_constraint("uq_verifications_anomaly_user", "verifications", ["anomaly_id", "user_id"])

    op.execute("""
        UPDATE users u SET username = u.username || '_' || left(replace(u.id::text, '-', ''), 8) FROM (
            SELECT id, row_number() OVER (
                PARTITION BY lower(username) ORDER BY created_at ASC NULLS LAST, id ASC
            ) AS n FROM users
        ) d WHERE u.id = d.id AND d.n > 1
    """)
    op.create_index("uq_users_username_lower", "users", [sa.text("lower(username)")], unique=True)

    op.create_index(
        "ix_anomalies_geography", "anomalies", [sa.text("(geom::geography)")], postgresql_using="gist"
    )

    op.execute("""
        UPDATE users u SET verified_count = v.n FROM (
            SELECT user_id, count(*) AS n FROM verifications GROUP BY user_id
        ) v WHERE u.id = v.user_id
    """)

    connection = op.get_bind()
    rows = connection.execute(sa.text("SELECT id, comment FROM verifications WHERE comment LIKE '%&%;%'")).all()
    for row in rows:
        connection.execute(
            sa.text("UPDATE verifications SET comment = :comment WHERE id = :id"),
            {"comment": html.unescape(row.comment), "id": row.id},
        )


def downgrade() -> None:
    # Veri düzeltmeleri geri alınmaz: silinen kopya oy ve eski kaçışlı metin geri üretilemez.
    op.drop_index("ix_anomalies_geography", table_name="anomalies", postgresql_using="gist")
    op.drop_index("uq_users_username_lower", table_name="users")
    op.drop_constraint("uq_verifications_anomaly_user", "verifications", type_="unique")
