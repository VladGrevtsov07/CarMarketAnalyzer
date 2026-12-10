from pydantic import BaseModel, EmailStr
from typing import Optional


# Схема для регистрации
class UserRegister(BaseModel):
    email: str
    password: str


# Схема для входа
class UserLogin(BaseModel):
    email: str
    password: str


# Информация о пользователе для ответа клиенту
class UserOut(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    default_region: Optional[str] = "Новосибирская область"
    role: str
    is_admin: bool = False
    created_at: Optional[str] = None

    class Config:
        from_attributes = True


# Ответ при успешном входе/регистрации (JWT)
class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserOut