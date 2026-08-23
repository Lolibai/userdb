import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm'

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Index('UQ_users_name', { unique: true })
  @Column({ type: 'varchar', length: 255 })
  name: string

  /**
   * bcrypt hash. `select: false` keeps it out of every query that does not ask
   * for it explicitly, so it cannot leak into a response by accident.
   */
  @Column({ type: 'varchar', length: 255, select: false })
  password: string

  /** True while the user has a live socket connection. */
  @Column({ type: 'boolean', default: false })
  status: boolean

  @CreateDateColumn({ type: 'timestamptz' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz' })
  updatedAt: Date
}
