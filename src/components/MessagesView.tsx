import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Send, Plus, Search, X, MessageSquare } from 'lucide-react';
import type { Socket } from 'socket.io-client';
import { apiRequest, ApiError } from '../lib/api';
import { formatRelativeTime, formatShortTime } from '../lib/format';
import { Avatar } from './Avatar';
import { AnimatedModal } from './AnimatedModal';
import type { AuthUser, ChatMessage, ConversationItem, UserSummary } from '../types';

interface MessagesViewProps {
  currentUser: AuthUser;
  socket: Socket | null;
  initialPartnerId: string | null;
  onlineUserIds: string[];
  onUnreadChanged: () => void;
  onSelectProfile: (username: string) => void;
}

export function MessagesView({
  currentUser,
  socket,
  initialPartnerId,
  onlineUserIds,
  onUnreadChanged,
  onSelectProfile,
}: MessagesViewProps) {
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activePartner, setActivePartner] = useState<{
    id: string;
    username: string;
    fullName: string;
    headline: string;
    avatarUrl: string;
    isOnline: boolean;
  } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [partnerTyping, setPartnerTyping] = useState(false);

  // New conversation modal
  const [newChatOpen, setNewChatOpen] = useState(false);
  const [peopleQuery, setPeopleQuery] = useState('');
  const [peopleResults, setPeopleResults] = useState<UserSummary[]>([]);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await apiRequest<{ conversations: ConversationItem[] }>(
        '/api/messages/conversations'
      );
      setConversations(res.conversations);
    } catch {
      // Ignore
    } finally {
      setLoadingList(false);
    }
  }, []);

  const openThread = useCallback(
    async (partnerId: string) => {
      setLoadingThread(true);
      setError('');
      setPartnerTyping(false);
      try {
        const res = await apiRequest<{
          partner: {
            id: string;
            username: string;
            fullName: string;
            headline: string;
            avatarUrl: string;
            isOnline: boolean;
          };
          messages: ChatMessage[];
        }>(`/api/messages/${partnerId}`);
        setActivePartner(res.partner);
        setMessages(res.messages);
        await loadConversations();
        onUnreadChanged();
      } catch (err) {
        setError(err instanceof ApiError ? err.message : 'Unable to open conversation.');
      } finally {
        setLoadingThread(false);
      }
    },
    [loadConversations, onUnreadChanged]
  );

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (initialPartnerId) {
      openThread(initialPartnerId);
    }
  }, [initialPartnerId, openThread]);

  // Real-time Socket.IO listeners
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg: ChatMessage) => {
      loadConversations();
      if (
        activePartner &&
        ((msg.senderId === activePartner.id && msg.receiverId === currentUser.id) ||
          (msg.senderId === currentUser.id && msg.receiverId === activePartner.id))
      ) {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        if (msg.senderId === activePartner.id) {
          setPartnerTyping(false);
        }
      }
    };

    const handleTypingStart = (payload: { fromUserId: string }) => {
      if (activePartner && payload.fromUserId === activePartner.id) {
        setPartnerTyping(true);
      }
    };

    const handleTypingStop = (payload: { fromUserId: string }) => {
      if (activePartner && payload.fromUserId === activePartner.id) {
        setPartnerTyping(false);
      }
    };

    socket.on('message:new', handleNewMessage);
    socket.on('typing:start', handleTypingStart);
    socket.on('typing:stop', handleTypingStop);

    return () => {
      socket.off('message:new', handleNewMessage);
      socket.off('typing:start', handleTypingStart);
      socket.off('typing:stop', handleTypingStop);
    };
  }, [socket, activePartner, currentUser.id, loadConversations]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, partnerTyping]);

  // Search users for New Chat modal
  useEffect(() => {
    if (!newChatOpen) return;
    const timer = setTimeout(async () => {
      try {
        const res = await apiRequest<{ users: UserSummary[] }>(
          `/api/users/search?q=${encodeURIComponent(peopleQuery.trim())}`
        );
        setPeopleResults(res.users.filter((u) => u.id !== currentUser.id));
      } catch {
        // Ignore
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [newChatOpen, peopleQuery, currentUser.id]);

  function handleDraftChange(val: string) {
    setDraft(val);
    if (!socket || !activePartner) return;
    socket.emit('typing:start', { toUserId: activePartner.id });
    if (typingTimerRef.current) window.clearTimeout(typingTimerRef.current);
    typingTimerRef.current = window.setTimeout(() => {
      socket.emit('typing:stop', { toUserId: activePartner.id });
    }, 1400);
  }

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!activePartner || !draft.trim() || sending) return;
    const content = draft.trim();
    setSending(true);
    setError('');

    if (socket?.connected) {
      socket.emit('typing:stop', { toUserId: activePartner.id });
      socket.emit(
        'message:send',
        { receiverId: activePartner.id, content },
        (ack: { ok: boolean; message?: ChatMessage; error?: string }) => {
          setSending(false);
          if (ack?.ok && ack.message) {
            setDraft('');
            setMessages((prev) =>
              prev.some((m) => m.id === ack.message!.id) ? prev : [...prev, ack.message!]
            );
            loadConversations();
          } else {
            setError(ack?.error || 'Failed to send message.');
          }
        }
      );
      return;
    }

    // REST fallback when socket is reconnecting
    try {
      const res = await apiRequest<{ message: ChatMessage }>(
        `/api/messages/${activePartner.id}`,
        { method: 'POST', body: { content } }
      );
      setDraft('');
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      loadConversations();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-148px)] min-h-[540px]">
      {/* Left Conversation List */}
      <aside className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 flex flex-col min-h-0">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <h1 className="font-display font-bold text-base text-slate-900">Messages</h1>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Chat</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {loadingList ? (
            <p className="p-5 text-xs text-slate-400">Loading conversations...</p>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <p className="text-sm font-medium text-slate-800">No conversations yet</p>
              <p className="text-xs text-slate-500">
                Click New Chat to start messaging any ConnectHub member in real time.
              </p>
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = activePartner?.id === conv.partner.id;
              const isOnline =
                conv.partner.isOnline || onlineUserIds.includes(conv.partner.id);
              return (
                <button
                  key={conv.partner.id}
                  type="button"
                  onClick={() => openThread(conv.partner.id)}
                  className={`w-full p-3.5 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <Avatar
                    src={conv.partner.avatarUrl}
                    name={conv.partner.fullName}
                    size="sm"
                    isOnline={isOnline}
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {conv.partner.fullName}
                      </span>
                      <span className="text-[11px] text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(conv.lastMessage.createdAt)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 truncate">
                        {conv.lastMessage.senderId === currentUser.id ? 'You: ' : ''}
                        {conv.lastMessage.content}
                      </p>
                      {conv.unreadCount > 0 ? (
                        <span className="text-[11px] font-semibold text-blue-600 tabular-nums shrink-0">
                          {conv.unreadCount} new
                        </span>
                      ) : null}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Chat Thread */}
      <section className="md:col-span-8 flex flex-col min-h-0 bg-slate-50/50">
        {activePartner ? (
          <>
            <header className="px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => onSelectProfile(activePartner.username)}
                className="flex items-center gap-3 min-w-0 text-left cursor-pointer"
              >
                <Avatar
                  src={activePartner.avatarUrl}
                  name={activePartner.fullName}
                  size="sm"
                  isOnline={
                    activePartner.isOnline || onlineUserIds.includes(activePartner.id)
                  }
                />
                <div className="min-w-0">
                  <p className="font-display font-semibold text-sm text-slate-900 truncate hover:underline">
                    {activePartner.fullName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    @{activePartner.username} ·{' '}
                    {activePartner.isOnline || onlineUserIds.includes(activePartner.id)
                      ? 'Online now'
                      : 'Offline'}
                  </p>
                </div>
              </button>
            </header>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {loadingThread ? (
                <p className="text-xs text-slate-400 text-center py-6">Loading messages...</p>
              ) : messages.length === 0 ? (
                <div className="text-center py-10 space-y-1">
                  <p className="text-sm font-medium text-slate-800">
                    Start a conversation with {activePartner.fullName}
                  </p>
                  <p className="text-xs text-slate-500">
                    Messages are delivered in real time over Socket.IO and persisted to SQLite.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const mine = msg.senderId === currentUser.id;
                  return (
                    <div
                      key={msg.id}
                      className={`flex ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          mine
                            ? 'bg-blue-600 text-white rounded-br-sm'
                            : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        <p
                          className={`text-[10px] mt-1 tabular-nums ${
                            mine ? 'text-blue-100 text-right' : 'text-slate-400'
                          }`}
                        >
                          {formatShortTime(msg.createdAt)}
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
              {partnerTyping ? (
                <div className="text-xs text-slate-500 italic">
                  {activePartner.fullName} is typing...
                </div>
              ) : null}
              <div ref={messagesEndRef} />
            </div>

            {error ? (
              <p className="px-5 py-2 text-xs text-red-600 bg-red-50 border-t border-red-100">
                {error}
              </p>
            ) : null}

            <form
              onSubmit={handleSend}
              className="p-3.5 bg-white border-t border-slate-200 flex items-center gap-2.5"
            >
              <input
                type="text"
                value={draft}
                onChange={(e) => handleDraftChange(e.target.value)}
                placeholder={`Message ${activePartner.fullName}...`}
                maxLength={2000}
                className="flex-1 px-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600"
              />
              <button
                type="submit"
                disabled={sending || !draft.trim()}
                aria-label="Send message"
                className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <p className="font-display font-semibold text-base text-slate-900">
                Select a conversation
              </p>
              <p className="text-sm text-slate-500 max-w-xs mt-1">
                Choose an existing thread on the left or start a new private message.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNewChatOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
            >
              Start New Conversation
            </button>
          </div>
        )}
      </section>

      {/* Animated New Chat Picker Modal */}
      <AnimatedModal
        open={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        ariaLabel="Start a new message"
        maxWidthClass="max-w-md"
      >
        <div className="bg-white border border-slate-200 rounded-xl w-full max-h-[75vh] flex flex-col shadow-xl">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="font-display font-semibold text-base text-slate-900">New Message</h2>
            <button
              type="button"
              onClick={() => setNewChatOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={peopleQuery}
                onChange={(e) => setPeopleQuery(e.target.value)}
                placeholder="Search people by name or username..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-blue-600 transition-colors"
              />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 p-2">
            {peopleResults.map((person) => (
              <button
                key={person.id}
                type="button"
                onClick={() => {
                  setNewChatOpen(false);
                  openThread(person.id);
                }}
                className="w-full p-2.5 flex items-center gap-3 hover:bg-slate-50 rounded-lg text-left transition-colors cursor-pointer"
              >
                <Avatar
                  src={person.avatarUrl}
                  name={person.fullName}
                  size="sm"
                  isOnline={person.isOnline || onlineUserIds.includes(person.id)}
                />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {person.fullName}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    @{person.username}
                    {person.headline ? ` · ${person.headline}` : ''}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </AnimatedModal>
    </div>
  );
}
