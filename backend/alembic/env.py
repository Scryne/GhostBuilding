import asyncio
from logging.config import fileConfig

from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context

# Setup GhostBuilding app
import os
import sys

sys.path.append(os.path.dirname(os.path.dirname(__file__)))

from app.config import settings
from app.models import Base

config_alembic = context.config
config_alembic.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

if config_alembic.config_file_name is not None:
    fileConfig(config_alembic.config_file_name)

target_metadata = Base.metadata

def include_object(object, name, type_, reflected, compare_to):
    # Eklentilerin tabloları (spatial_ref_sys, postgis_tiger_geocoder…) modelde yoktur; "silinmiş" sayılmasın.
    # Yalnız eklentiye ait olanlar atlanır: elle açılmış, modelde olmayan tablo yine fark olarak görünür.
    if type_ == "table" and reflected and compare_to is None:
        return name not in extension_tables
    return True


extension_tables: set[str] = {"spatial_ref_sys"}


def load_extension_tables(connection: Connection) -> None:
    rows = connection.execute(
        text(
            "SELECT c.relname FROM pg_depend d JOIN pg_class c ON c.oid = d.objid "
            "WHERE d.classid = 'pg_class'::regclass AND d.deptype = 'e' AND c.relkind IN ('r', 'p')"
        )
    )
    extension_tables.update(rows.scalars())
    # Açık kalan işlem Alembic'e "dış işlem" görünür ve göçler kaydedilmezdi.
    connection.rollback()

def run_migrations_offline() -> None:
    url = config_alembic.get_main_option("sqlalchemy.url")
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
        include_object=include_object
    )

    with context.begin_transaction():
        context.run_migrations()

def do_run_migrations(connection: Connection) -> None:
    load_extension_tables(connection)
    context.configure(
        connection=connection, 
        target_metadata=target_metadata,
        include_object=include_object,
        compare_type=True
    )

    with context.begin_transaction():
        context.run_migrations()

async def run_async_migrations() -> None:
    connectable = async_engine_from_config(
        config_alembic.get_section(config_alembic.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()

def run_migrations_online() -> None:
    asyncio.run(run_async_migrations())

if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
