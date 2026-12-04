export type UserRole =
  | 'resident'
  | 'staff'
  | 'secretary'
  | 'treasurer'
  | 'kagawad'
  | 'captain'
  | 'admin'
  | 'super_admin'

export type VerificationStatus = 'Pending' | 'Verified' | 'Rejected'

export type RequestStatus =
  | 'Pending'
  | 'Approved'
  | 'Ready for Pickup'
  | 'Released'
  | 'Rejected'

export interface Profile {
  id: string
  email: string
  fullname: string | null
  role: UserRole | string
  birthday?: string | null
  address?: string | null
  contact?: string | null
  civil_status?: string | null
  occupation?: string | null
  emergency_contact_name?: string | null
  emergency_contact_number?: string | null
  emergency_contact_relationship?: string | null
  valid_id_uploaded?: boolean
  id_url?: string | null
  household_id?: string | null
  household_head?: string | null
  household_members?: number | null
  verification_status: VerificationStatus | string
  verification_notes?: string | null
  verified_by?: string | null
  verified_at?: string | null
  created_at?: string
}

export interface DocumentRequest {
  id: string
  user_id: string
  document_type: string
  purpose: string
  status: RequestStatus | string
  reference_number: string
  fee?: number | null
  notify_method?: 'email' | 'sms' | 'app' | string
  attachment_name?: string | null
  attachment_url?: string | null
  remarks?: string | null
  processed_by?: string | null
  date_requested: string
  date_processed?: string | null
  profiles?: Pick<Profile, 'fullname' | 'email' | 'contact'>
}

export interface Announcement {
  id: string
  title: string
  content: string
  category: 'General' | 'Event' | 'Cleanup Drive' | 'Health' | 'Emergency' | string
  created_by: string
  created_at: string
  updated_at?: string
  is_pinned?: boolean
}

export interface CorrectionRequest {
  id: string
  user_id: string
  field_name: 'fullname' | 'birthday' | string
  requested_value: string
  reason: string
  status: 'Pending' | 'Approved' | 'Rejected' | string
  reviewed_by?: string | null
  created_at: string
  profiles?: Pick<Profile, 'fullname' | 'email'>
}

export interface ChatMessage {
  id: string
  sender_id: string
  receiver_id: string
  content: string
  is_read?: boolean
  created_at: string
}

export interface NotificationItem {
  id: string
  user_id: string
  title: string
  message: string
  is_read: boolean
  created_at: string
}

export interface VerificationLog {
  id: string
  user_id: string
  admin_id: string
  status: 'Verified' | 'Rejected' | string
  notes: string
  created_at: string
  profiles?: Pick<Profile, 'fullname' | 'email'>
}

export interface AuditLog {
  id: string
  action: string
  user_name: string
  reference_number?: string | null
  created_at: string
}