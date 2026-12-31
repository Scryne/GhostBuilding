from sqlalchemy import Column, String, Float, Integer, Boolean, DateTime, Index, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid
from app.db.base_class import Base
from app.models.enums import UserRole

class User(Base):
    __tablename__ = "users"
    # Büyük/küçük harf farkıyla başkasının adı alınamaz.
    __table_args__ = (Index("uq_users_username_lower", text("lower(username)"), unique=True),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    email = Column(String, unique=True, index=True, nullable=False)
    username = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=True)  # bcrypt hash

    role = Column(String, default=UserRole.USER.value, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    is_verified = Column(Boolean, default=False, nullable=False)  # Email doğrulaması
    # Oturum sürümü: access/refresh token'ları bunu ``tv`` claim'i olarak taşır. Şifre
    # sıfırlama bir artırır, böylece önceki tüm oturumlar geçersiz kalır.
    session_version = Column(Integer, default=0, server_default=text("0"), nullable=False)

    trust_score = Column(Float, default=50.0)
    verified_count = Column(Integer, default=0)
    submitted_count = Column(Integer, default=0)

    created_at = Column(DateTime(timezone=True), server_default=text('now()'))

    verifications = relationship("Verification", back_populates="user")

    def __repr__(self):
        return f"<User {self.username} (Role: {self.role}, Trust: {self.trust_score})>"
