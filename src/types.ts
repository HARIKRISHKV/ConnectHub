export interface UserSummary {
  id: string;
  username: string;
  fullName: string;
  headline: string;
  avatarUrl: string;
  role?: string;
  bio?: string;
  followersCount?: number;
  followingCount?: number;
  postsCount?: number;
  isFollowing?: boolean;
  isOnline?: boolean;
}

export interface AuthUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string;
  coverUrl: string;
  role: 'USER' | 'ADMIN' | string;
  isPrivate: boolean;
  showOnlineStatus: boolean;
  allowMessagesFrom: 'EVERYONE' | 'FOLLOWING' | string;
  createdAt: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
}

export interface UserProfile {
  id: string;
  username: string;
  fullName: string;
  headline: string;
  bio: string;
  location: string;
  website: string;
  avatarUrl: string;
  coverUrl: string;
  role: string;
  isPrivate: boolean;
  showOnlineStatus: boolean;
  allowMessagesFrom: string;
  createdAt: string;
  followersCount: number;
  followingCount: number;
  postsCount: number;
  isFollowing: boolean;
  isOwner: boolean;
  canViewPosts: boolean;
  isOnline: boolean;
}

export interface PostItem {
  id: string;
  content: string;
  imageUrl: string;
  visibility: string;
  shareCount: number;
  createdAt: string;
  author: {
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
    role: string;
  };
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  isBookmarked: boolean;
}

export interface CommentItem {
  id: string;
  postId: string;
  content: string;
  createdAt: string;
  author: {
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
    role: string;
  };
}

export interface ConversationItem {
  partner: {
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
    isOnline: boolean;
  };
  lastMessage: {
    id: string;
    content: string;
    senderId: string;
    createdAt: string;
    isRead: boolean;
  };
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  receiverId: string;
  content: string;
  isRead: boolean;
  createdAt: string;
  sender: {
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string;
  };
  receiver: {
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string;
  };
}

export interface NotificationItem {
  id: string;
  userId: string;
  actorId: string;
  type: 'LIKE' | 'COMMENT' | 'FOLLOW' | 'MESSAGE' | 'SHARE' | string;
  postId?: string | null;
  message: string;
  isRead: boolean;
  createdAt: string;
  actor: {
    id: string;
    username: string;
    fullName: string;
    avatarUrl: string;
  };
  post?: {
    id: string;
    content: string;
    imageUrl: string;
  } | null;
}

export interface AdminStats {
  totalUsers: number;
  activeUsers: number;
  suspendedUsers: number;
  totalPosts: number;
  totalComments: number;
  totalLikes: number;
  totalMessages: number;
  pendingReports: number;
  totalReports: number;
}

export type AppView =
  | 'feed'
  | 'explore'
  | 'messages'
  | 'notifications'
  | 'bookmarks'
  | 'profile'
  | 'settings'
  | 'admin';
