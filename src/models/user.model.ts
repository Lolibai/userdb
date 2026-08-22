import { HydratedDocument, Schema, model } from 'mongoose'

export interface IUser {
  name: string
  status: boolean
  password: string
}

export type UserDocument = HydratedDocument<IUser>

const userSchema = new Schema<IUser>({
  name: {
    type: String,
    unique: true,
    required: true,
  },
  status: {
    type: Boolean,
    default: false,
  },
  password: {
    type: String,
    required: true,
  },
})

export default model<IUser>('User', userSchema)
