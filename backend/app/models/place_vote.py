import uuid

from sqlalchemy import Column, DateTime, ForeignKey, Index, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import UUID

from app.db.base_class import Base


class PlaceVote(Base):
    """Gizemli bir yer için kullanıcının görüşü. Yerler veritabanında değil, app/place_ids.json'dadır."""

    __tablename__ = "place_votes"
    __table_args__ = (
        UniqueConstraint("place_id", "user_id", name="uq_place_votes_place_user"),
        Index("ix_place_votes_user_id", "user_id"),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    place_id = Column(String(120), nullable=False)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    vote = Column(String(16), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=text("now()"))

    def __repr__(self) -> str:
        return f"<PlaceVote {self.vote} on {self.place_id}>"
