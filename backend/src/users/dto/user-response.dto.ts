import { publicFields } from '../../common/serialization/public-view';
import { USER_PUBLIC_FIELDS, type User } from '../entities/user.entity';

export function toUserResponse(user: User) {
  return publicFields(user, USER_PUBLIC_FIELDS);
}
export type UserResponseDto = ReturnType<typeof toUserResponse>;
