export type Role = 'owner' | 'coadmin' | 'regular' | 'restricted' | 'banned';
export type SpaceType = 'group' | 'channel' | 'dm' | 'saved' | 'comment';
export type ContentType = 'text' | 'image' | 'video' | 'file' | 'voice' | 'audio' | 'poll' | 'location' | 'contact' | 'call' | 'system' | 'gif' | 'sticker';

export interface Profile {
  id: number;
  user_id: string;
  username: string;
  display_name: string;
  bio: string;
  avatar_url: string;
  status: string;
  last_seen: string;
  privacy_read_receipts: boolean;
  privacy_online: boolean;
  is_business: boolean;
  greeting: string;
  away_message: string;
  theme: string;
  phone: string;
  created_at: string;
}

export interface Membership {
  id: number;
  space_id: number;
  user_id: number;
  auth_id: string;
  role: Role;
  perms_send_text: boolean;
  perms_send_media: boolean;
  perms_send_polls: boolean;
  perms_add_members: boolean;
  perms_pin: boolean;
  perms_change_info: boolean;
  perms_delete_messages: boolean;
  perms_ban: boolean;
  perms_invite: boolean;
  perms_manage_topics: boolean;
  perms_create_polls: boolean;
  muted_until?: string | null;
  joined_at: string;
  last_read_at: string;
  last_active: string;
  unread_count: number;
  folder: string;
  archived: boolean;
  notify_sound: string;
  labels: string;
  nickname: string;
  profile?: Profile;
}

export interface Space {
  id: number;
  type: SpaceType;
  title: string;
  handle: string;
  description: string;
  avatar_url: string;
  owner_id: number;
  is_public: boolean;
  slow_mode: number;
  anonymous_posting: boolean;
  parent_space_id?: number;
  parent_message_id?: number;
  subscriber_count: number;
  view_count: number;
  wallpaper: string;
  archived: boolean;
  comments_locked: boolean;
  created_at: string;
  membership?: Membership;
  last_message?: Message | null;
  member_count?: number;
  pins?: Message[];
}

export interface Reaction {
  id: number;
  message_id: number;
  user_id: number;
  emoji: string;
  created_at: string;
  profile?: Profile;
}

export interface Poll {
  id: number;
  message_id: number;
  space_id: number;
  question: string;
  options: string[];
  is_multi: boolean;
  is_quiz: boolean;
  is_anonymous: boolean;
  closes_at?: string | null;
  correct_option?: number | null;
  votes: Vote[];
}

export interface Vote {
  id: number;
  poll_id: number;
  user_id: number;
  option_index: number;
  created_at: string;
}

export interface Message {
  id: number;
  space_id: number;
  sender_id: number;
  content: string;
  content_type: ContentType | string;
  media_url: string;
  media_type: string;
  media_name: string;
  media_size: number;
  waveform: string;
  reply_to_id: number;
  quote_text: string;
  forwarded_from: string;
  strip_sender: boolean;
  scheduled_at?: string | null;
  is_silent: boolean;
  is_pinned: boolean;
  pin_order: number;
  edited_at?: string | null;
  edit_history?: { content: string; at: string }[];
  deleted_at?: string | null;
  deleted_for?: string;
  view_count: number;
  metadata: Record<string, unknown>;
  created_at: string;
  sender?: Profile | null;
  reactions?: Reaction[];
  poll?: Poll | null;
  parent?: Message | null;
}

export interface Story {
  id: number;
  user_id: number;
  media_url: string;
  media_type: string;
  caption: string;
  privacy: string;
  background: string;
  created_at: string;
  expires_at: string;
  author?: Profile | null;
  seen?: boolean;
}

export interface CallRec {
  id: number;
  space_id: number;
  host_id: number;
  kind: string;
  title: string;
  status: string;
  join_token: string;
  started_at: string;
  ended_at?: string | null;
  created_at: string;
  participants?: CallPart[];
}

export interface CallPart {
  id: number;
  call_id: number;
  user_id: number;
  role: string;
  is_speaking: boolean;
  is_viewer: boolean;
  joined_at?: string | null;
  left_at?: string | null;
  profile?: Profile | null;
}

export interface Product {
  id: number;
  catalog_id: number;
  sku: string;
  name: string;
  description: string;
  price: number;
  images: string[];
  stock: number;
}

export interface Catalog {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  currency: string;
  products: Product[];
}

export interface InviteLink {
  id: number;
  space_id: number;
  token: string;
  created_by: number;
  max_uses: number;
  use_count: number;
  expires_at?: string | null;
  require_approval: boolean;
  revoked: boolean;
  created_at: string;
}

export interface Report {
  id: number;
  space_id: number;
  message_id: number;
  reporter_id: number;
  target_user_id: number;
  category: string;
  details: string;
  status: string;
  created_at: string;
}

export interface DeviceSession {
  id: number;
  user_id: number;
  device_name: string;
  device_type: string;
  last_active: string;
  is_primary: boolean;
  revoked: boolean;
  created_at: string;
}

export interface QuickReply {
  id: number;
  user_id: number;
  shortcut: string;
  body: string;
}
