import { createRouter, createWebHashHistory, type RouteRecordRaw } from 'vue-router'

/** Hash routing → works on GitHub Pages and from the PWA cache without server rewrites. */
export const routes: RouteRecordRaw[] = [
  { path: '/', name: 'dashboard', component: () => import('@/views/DashboardView.vue'), meta: { en: 'Dashboard', zh: '学习首页', icon: '🏠' } },
  { path: '/office', name: 'office', component: () => import('@/views/VirtualOfficeView.vue'), meta: { en: '3D Office', zh: '3D 虚拟公司', icon: '🏢' } },
  { path: '/self-introduction', name: 'self-intro', component: () => import('@/views/SelfIntroductionView.vue'), meta: { en: 'Self-introduction', zh: '自我介绍', icon: '🙋' } },
  { path: '/interview', name: 'interview', component: () => import('@/views/InterviewView.vue'), meta: { en: 'Interview', zh: '面试中心', icon: '🎤' } },
  { path: '/workplace', name: 'workplace', component: () => import('@/views/CourseListView.vue'), props: { category: 'workplace' }, meta: { en: 'Workplace', zh: '职场场景', icon: '💼' } },
  { path: '/technical', name: 'technical', component: () => import('@/views/CourseListView.vue'), props: { category: 'technical' }, meta: { en: 'Technical 3D', zh: '技术英语', icon: '🧩' } },
  { path: '/meetings', name: 'meetings', component: () => import('@/views/MeetingView.vue'), meta: { en: 'Meetings', zh: '会议模拟', icon: '👥' } },
  { path: '/vocabulary', name: 'vocabulary', component: () => import('@/views/VocabularyView.vue'), meta: { en: 'Vocabulary', zh: '主动词汇', icon: '📚' } },
  { path: '/shadowing', name: 'shadowing', component: () => import('@/views/CourseListView.vue'), props: { category: 'shadowing' }, meta: { en: 'Shadowing', zh: '跟读训练', icon: '🔁' } },
  { path: '/speaking', name: 'speaking', component: () => import('@/views/SpeakingStudioView.vue'), meta: { en: 'Speaking Studio', zh: '口语工作室', icon: '🎙️' } },
  { path: '/tv', name: 'tv', component: () => import('@/views/EnglishTVView.vue'), meta: { en: 'IT English TV', zh: '英语电视台', icon: '📺' } },
  { path: '/roleplay', name: 'roleplay', component: () => import('@/views/RoleplayView.vue'), meta: { en: 'AI Roleplay', zh: '角色扮演', icon: '🎭' } },
  { path: '/review', name: 'review', component: () => import('@/views/ReviewView.vue'), meta: { en: 'Review', zh: '复习中心', icon: '🧠' } },
  { path: '/favorites', name: 'favorites', component: () => import('@/views/FavoritesView.vue'), meta: { en: 'Favourites', zh: '收藏与错题', icon: '⭐' } },
  { path: '/analytics', name: 'analytics', component: () => import('@/views/AnalyticsView.vue'), meta: { en: 'Analytics', zh: '学习分析', icon: '📈' } },
  { path: '/content', name: 'content', component: () => import('@/views/ContentManagerView.vue'), meta: { en: 'Content Manager', zh: '内容管理', icon: '🗂️' } },
  { path: '/settings', name: 'settings', component: () => import('@/views/SettingsView.vue'), meta: { en: 'Settings', zh: '设置', icon: '⚙️' } },
  { path: '/course/:id', name: 'course', component: () => import('@/views/CourseDetailView.vue'), props: true, meta: { hidden: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
]

export const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})
