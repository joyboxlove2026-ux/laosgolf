import React, { useEffect, useState, useCallback } from 'react';
import {
  ArrowLeft,
  Eye,
  Heart,
  MessageSquare,
  Plus,
  Send,
  Star,
  Trash2,
} from 'lucide-react';
import type { CommunityCommentRecord, CommunityPostRecord, SafeUser } from '../server/types.ts';
import type { AppRoute } from '../components/ShellLayout.tsx';
import { apiRequest } from '../lib/api.ts';
import { formatDateKo, formatGradeKo } from '../lib/format.ts';

interface CommunityPageProps {
  user: SafeUser;
  onNavigate: (route: AppRoute) => void;
}

const CATEGORIES = [
  { label: '전체', value: '전체' },
  { label: '라운딩 후기', value: '후기' },
  { label: '동행/조인 모집', value: '동행모집' },
  { label: '질문·팁', value: '질문팁' },
  { label: '자유소통', value: '자유' },
] as const;

export const CommunityPage: React.FC<CommunityPageProps> = ({ user, onNavigate }) => {
  const [posts, setPosts] = useState<CommunityPostRecord[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('전체');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active detail view post
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [activePost, setActivePost] = useState<CommunityPostRecord | null>(null);
  const [activeComments, setActiveComments] = useState<CommunityCommentRecord[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [commentInput, setCommentInput] = useState('');

  // New Post modal state
  const [writeOpen, setWriteOpen] = useState(false);
  const [formCategory, setFormCategory] = useState<'후기' | '동행모집' | '질문팁' | '자유'>('후기');
  const [formTitle, setFormTitle] = useState('');
  const [formBody, setFormBody] = useState('');
  const [formRating, setFormRating] = useState(5);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const url =
        selectedCategory === '전체'
          ? '/api/community/posts'
          : `/api/community/posts?category=${encodeURIComponent(selectedCategory)}`;
      const res = await apiRequest<{ posts: CommunityPostRecord[] }>(url);
      setPosts(res.posts);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '게시글 목록을 불러오지 못했습니다.');
    } finally {
      setLoading(false);
    }
  }, [selectedCategory]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const loadPostDetail = async (postId: string) => {
    setDetailLoading(true);
    try {
      const res = await apiRequest<{
        post: CommunityPostRecord;
        comments: CommunityCommentRecord[];
      }>(`/api/community/posts/${postId}`);
      setActivePost(res.post);
      setActiveComments(res.comments);
      setActivePostId(postId);
    } catch (err) {
      alert(err instanceof Error ? err.message : '게시글을 불러오지 못했습니다.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!formTitle.trim() || !formBody.trim()) {
      setFormError('제목과 내용을 모두 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/api/community/posts', {
        method: 'POST',
        body: JSON.stringify({
          category: formCategory,
          title: formTitle,
          body: formBody,
          rating: formCategory === '후기' ? formRating : undefined,
        }),
      });
      setWriteOpen(false);
      setFormTitle('');
      setFormBody('');
      setFormRating(5);
      loadPosts();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : '게시글 작성에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLike = async (postId: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    try {
      const res = await apiRequest<{ post: CommunityPostRecord }>(
        `/api/community/posts/${postId}/like`,
        { method: 'POST' }
      );
      setPosts((prev) => prev.map((p) => (p.id === postId ? res.post : p)));
      if (activePost?.id === postId) {
        setActivePost(res.post);
      }
    } catch (err) {
      alert(err instanceof Error ? err.message : '좋아요 처리에 실패했습니다.');
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePostId || !commentInput.trim()) return;
    try {
      const res = await apiRequest<{
        comment: CommunityCommentRecord;
        post: CommunityPostRecord;
      }>(`/api/community/posts/${activePostId}/comments`, {
        method: 'POST',
        body: JSON.stringify({ body: commentInput }),
      });
      setActiveComments((prev) => [...prev, res.comment]);
      setActivePost(res.post);
      setCommentInput('');
      setPosts((prev) => prev.map((p) => (p.id === res.post.id ? res.post : p)));
    } catch (err) {
      alert(err instanceof Error ? err.message : '댓글 등록에 실패했습니다.');
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!window.confirm('정말 이 게시글을 삭제하시겠습니까?')) return;
    try {
      await apiRequest(`/api/community/posts/${postId}`, { method: 'DELETE' });
      setActivePostId(null);
      setActivePost(null);
      loadPosts();
    } catch (err) {
      alert(err instanceof Error ? err.message : '삭제에 실패했습니다.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-4 sm:py-8 space-y-6">
      {/* Header & Write Button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigate({ name: 'home' })}
            className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-semibold text-[#5C645E] hover:text-[#0F3D2E] mb-1"
          >
            <ArrowLeft className="w-4 h-4" />
            라운지로 돌아가기
          </button>
          <div className="font-serif-accent text-xs tracking-widest text-[#8C6D2B] uppercase">
            Member Community &amp; Reviews
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#0F3D2E] mt-0.5">
            동문 회원 라운딩 후기 &amp; 소통 게시판
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setWriteOpen(true)}
          className="min-h-[46px] px-4 rounded-xl bg-[#0F3D2E] text-white text-sm font-bold hover:bg-[#0A2B20] transition-colors flex items-center justify-center gap-2 whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 text-[#C9A55C]" />
          글 작성하기
        </button>
      </div>

      {/* Category Tabs */}
      <div className="-mx-3.5 px-3.5 sm:mx-0 sm:px-0 overflow-x-auto">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-white border border-[#E4DFD3]">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.value;
            return (
              <button
                key={cat.value}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat.value);
                  setActivePostId(null);
                  setActivePost(null);
                }}
                className={`min-h-[40px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#0F3D2E] text-white'
                    : 'text-[#5C645E] hover:text-[#0F3D2E] hover:bg-[#F7F5EF]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Layout */}
      {activePostId && activePost ? (
        /* Post Detail View */
        <div className="rounded-xl bg-white border border-[#E4DFD3] p-5 sm:p-8 space-y-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E4DFD3]">
            <button
              type="button"
              onClick={() => {
                setActivePostId(null);
                setActivePost(null);
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5C645E] hover:text-[#0F3D2E]"
            >
              <ArrowLeft className="w-4 h-4" />
              목록으로
            </button>
            {(activePost.userId === user.id || user.grade === 'admin') && (
              <button
                type="button"
                onClick={() => handleDeletePost(activePost.id)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#B4463C] hover:text-[#93342B]"
              >
                <Trash2 className="w-3.5 h-3.5" />
                삭제
              </button>
            )}
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-[#8C6D2B]">
                [{activePost.category === '후기' ? '라운딩 후기' : activePost.category}]
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-[#1F2421]">{activePost.authorName}</span>
              <span className="text-[#5C645E]">({activePost.authorCompany})</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#5C645E]">{formatDateKo(activePost.createdAt)}</span>
            </div>

            <h2 className="text-xl font-bold text-[#0F3D2E]">{activePost.title}</h2>

            {activePost.rating && (
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i < activePost.rating!
                        ? 'text-[#C9A55C] fill-[#C9A55C]'
                        : 'text-[#E4DFD3]'
                    }`}
                  />
                ))}
                <span className="text-xs font-bold text-[#8C6D2B] ml-1">
                  {activePost.rating}.0 / 5.0
                </span>
              </div>
            )}
          </div>

          <div className="py-4 border-y border-[#E4DFD3] text-sm text-[#1F2421] leading-relaxed whitespace-pre-wrap">
            {activePost.body}
          </div>

          {/* Post Metrics / Like */}
          <div className="flex items-center justify-between gap-4 pt-2">
            <div className="flex items-center gap-4 text-xs text-[#5C645E]">
              <span className="flex items-center gap-1">
                <Eye className="w-4 h-4" />
                조회 {activePost.viewsCount}
              </span>
              <span className="flex items-center gap-1">
                <MessageSquare className="w-4 h-4" />
                댓글 {activePost.commentsCount}
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleLike(activePost.id)}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 rounded-lg border border-[#E4DFD3] text-xs font-semibold text-[#0F3D2E] hover:border-[#0F3D2E] transition-colors"
            >
              <Heart className="w-4 h-4 text-[#B4463C] fill-[#B4463C]/20" />
              좋아요 {activePost.likesCount}
            </button>
          </div>

          {/* Comments Section */}
          <div className="pt-6 border-t border-[#E4DFD3] space-y-5">
            <h3 className="text-base font-bold text-[#0F3D2E]">
              댓글 ({activeComments.length})
            </h3>

            <div className="space-y-3">
              {activeComments.map((comment) => (
                <div
                  key={comment.id}
                  className="rounded-xl border border-[#E4DFD3] bg-[#F7F5EF]/50 p-4 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#1F2421]">{comment.authorName}</span>
                      <span className="text-[#8C6D2B] font-medium">
                        [{formatGradeKo(comment.authorGrade)}]
                      </span>
                    </div>
                    <span className="text-[#5C645E]">{formatDateKo(comment.createdAt)}</span>
                  </div>
                  <p className="text-sm text-[#1F2421] leading-relaxed">{comment.body}</p>
                </div>
              ))}
              {activeComments.length === 0 && (
                <p className="text-xs text-[#5C645E] py-4 text-center">
                  등록된 댓글이 없습니다. 첫 댓글을 남겨보세요!
                </p>
              )}
            </div>

            {/* Add Comment Form */}
            <form onSubmit={handleAddComment} className="flex gap-2 pt-2">
              <input
                type="text"
                value={commentInput}
                onChange={(e) => setCommentInput(e.target.value)}
                placeholder="동문 회원에게 따뜻한 댓글을 남겨주세요..."
                className="flex-1 min-h-[46px] rounded-xl border border-[#E4DFD3] px-3.5 text-sm text-[#1F2421] focus:outline-none focus:border-[#0F3D2E]"
              />
              <button
                type="submit"
                className="min-h-[46px] px-5 rounded-xl bg-[#0F3D2E] text-white text-sm font-semibold hover:bg-[#0A2B20] transition-colors flex items-center gap-1.5 whitespace-nowrap"
              >
                <Send className="w-4 h-4 text-[#C9A55C]" />
                등록
              </button>
            </form>
          </div>
        </div>
      ) : (
        /* Posts List View */
        <div className="space-y-3">
          {loading ? (
            <div className="py-12 text-center text-xs text-[#5C645E]">
              게시글을 불러오고 있습니다...
            </div>
          ) : errorMsg ? (
            <div className="py-6 px-4 rounded-xl bg-red-50 text-red-800 text-xs text-center">
              {errorMsg}
            </div>
          ) : posts.length === 0 ? (
            <div className="py-12 rounded-xl bg-white border border-[#E4DFD3] text-center space-y-2">
              <p className="text-sm font-semibold text-[#1F2421]">등록된 게시글이 없습니다.</p>
              <p className="text-xs text-[#5C645E]">첫 번째 라운딩 후기나 조인 글을 작성해 보세요!</p>
            </div>
          ) : (
            posts.map((post) => (
              <article
                key={post.id}
                onClick={() => loadPostDetail(post.id)}
                className="group cursor-pointer rounded-xl bg-white border border-[#E4DFD3] p-4 sm:p-5 hover:border-[#0F3D2E] transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C645E]">
                    <span className="font-bold text-[#8C6D2B]">
                      [{post.category === '후기' ? '라운딩 후기' : post.category}]
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[#1F2421]">{post.authorName}</span>
                    <span className="hidden sm:inline">({post.authorCompany})</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatDateKo(post.createdAt)}</span>
                  </div>

                  {post.rating && (
                    <div className="flex items-center gap-0.5">
                      <Star className="w-3.5 h-3.5 text-[#C9A55C] fill-[#C9A55C]" />
                      <span className="text-xs font-bold text-[#8C6D2B] font-mono">
                        {post.rating}.0
                      </span>
                    </div>
                  )}
                </div>

                <h2 className="text-base sm:text-lg font-bold text-[#1F2421] group-hover:text-[#0F3D2E] transition-colors">
                  {post.title}
                </h2>

                <p className="text-xs sm:text-sm text-[#5C645E] line-clamp-2 leading-relaxed">
                  {post.body}
                </p>

                <div className="flex items-center justify-between pt-2 border-t border-[#E4DFD3]/60 text-xs text-[#5C645E]">
                  <div className="flex items-center gap-4">
                    <span className="flex items-center gap-1">
                      <Eye className="w-3.5 h-3.5" />
                      {post.viewsCount}
                    </span>
                    <span className="flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5" />
                      {post.commentsCount}
                    </span>
                    <span className="flex items-center gap-1">
                      <Heart className="w-3.5 h-3.5 text-[#B4463C]" />
                      {post.likesCount}
                    </span>
                  </div>
                  <span className="font-semibold text-[#0F3D2E] group-hover:underline">
                    자세히 보기 →
                  </span>
                </div>
              </article>
            ))
          )}
        </div>
      )}

      {/* Write Post Modal */}
      {writeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setWriteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl bg-white border border-[#E4DFD3] p-6 text-[#1F2421] space-y-5 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 pb-3 border-b border-[#E4DFD3]">
              <div>
                <p className="font-serif-accent text-xs tracking-widest text-[#C9A55C] uppercase">
                  Community Write
                </p>
                <h3 className="text-lg font-bold text-[#0F3D2E] mt-0.5">
                  새 게시글 작성
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setWriteOpen(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#5C645E] hover:bg-[#F7F5EF]"
              >
                ✕
              </button>
            </div>

            {formError && (
              <div className="rounded-lg bg-red-50 text-red-800 text-xs p-3">{formError}</div>
            )}

            <form onSubmit={handleCreatePost} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0F3D2E]">카테고리</label>
                <select
                  value={formCategory}
                  onChange={(e) => setFormCategory(e.target.value as any)}
                  className="w-full min-h-[46px] rounded-xl border border-[#E4DFD3] px-3.5 text-sm text-[#1F2421] bg-white focus:outline-none focus:border-[#0F3D2E]"
                >
                  <option value="후기">라운딩 후기</option>
                  <option value="동행모집">동행/조인 모집</option>
                  <option value="질문팁">질문·팁</option>
                  <option value="자유">자유소통</option>
                </select>
              </div>

              {formCategory === '후기' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-[#0F3D2E]">라운딩 만족도 평점</label>
                  <div className="flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setFormRating(star)}
                        className="p-1"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= formRating
                              ? 'text-[#C9A55C] fill-[#C9A55C]'
                              : 'text-[#E4DFD3]'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-bold text-[#8C6D2B] ml-2 font-mono">
                      {formRating}.0 / 5.0
                    </span>
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0F3D2E]">제목</label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="예: 레이크뷰 C.C 54홀 라운딩 후기 공유합니다"
                  className="w-full min-h-[46px] rounded-xl border border-[#E4DFD3] px-3.5 text-sm text-[#1F2421] focus:outline-none focus:border-[#0F3D2E]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#0F3D2E]">내용</label>
                <textarea
                  rows={6}
                  value={formBody}
                  onChange={(e) => setFormBody(e.target.value)}
                  placeholder="골프장 컨디션, 호텔, 식당, 가이드 및 동문 회원들과 나누고 싶은 이야기를 적어주세요..."
                  className="w-full rounded-xl border border-[#E4DFD3] p-3.5 text-sm text-[#1F2421] focus:outline-none focus:border-[#0F3D2E]"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setWriteOpen(false)}
                  className="flex-1 min-h-[48px] rounded-xl border border-[#E4DFD3] text-sm font-semibold text-[#5C645E] hover:bg-[#F7F5EF]"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 min-h-[48px] rounded-xl bg-[#0F3D2E] text-white text-sm font-bold hover:bg-[#0A2B20] disabled:opacity-50"
                >
                  {submitting ? '등록 중...' : '등록하기'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
