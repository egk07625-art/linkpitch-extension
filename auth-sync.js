/**
 * LinkPitch Auth Sync Script v4.0
 *
 * 역할: 웹 앱의 로그인 상태를 감지하여 확장 프로그램 저장소와 동기화합니다.
 *
 * v4.0 핵심 변경사항:
 * - 도메인 기반 스토리지 보호: 외부 사이트에서는 스토리지 수정/삭제 절대 금지
 * - 명시적 로그아웃 감지: 서비스 도메인 + bridge-ready + 사용자 없음 = 로그아웃
 * - 외부 탭에서도 마지막 로그인 상태 완벽 유지
 */

// ============================================
// 1. 도메인 체크 유틸리티
// ============================================

const ALLOWED_DOMAINS = [
  'localhost',
  '127.0.0.1',
  'linkpitch.co.kr',
];

const ALLOWED_LOCALHOST_PORTS = ['3000', '3001', '5173', ''];

/**
 * 현재 페이지가 서비스 도메인인지 확인
 * @returns {boolean}
 */
function isServiceDomain() {
  try {
    const hostname = window.location.hostname;
    const port = window.location.port;

    // localhost 체크 (포트 포함)
    if (hostname === 'localhost' || hostname === '127.0.0.1') {
      if (ALLOWED_LOCALHOST_PORTS.includes(port)) {
        return true;
      }
      console.log('[Auth-Sync] ⚠️ Localhost but blocked port:', port);
      return false;
    }

    // 프로덕션 도메인 체크 (서브도메인 포함)
    const isAllowed = ALLOWED_DOMAINS.some(domain =>
      hostname === domain || hostname.endsWith(`.${domain}`)
    );

    return isAllowed;

  } catch (error) {
    console.warn('[Auth-Sync] Domain check error:', error);
    return false;
  }
}

/**
 * 확장 프로그램 컨텍스트가 유효한지 확인
 * @returns {boolean}
 */
function isExtensionContextValid() {
  return !!(chrome.runtime && chrome.runtime.id);
}

// ============================================
// 2. 스토리지 조작 (도메인 보호 적용)
// ============================================

/**
 * 보안 스토리지 래퍼 - 서비스 도메인에서만 쓰기/삭제 허용
 */
const secureStorage = {
  /**
   * 스토리지에 데이터 저장 (서비스 도메인에서만)
   */
  set: (data, callback) => {
    if (!isServiceDomain()) {
      console.log('[Auth-Sync] 🛡️ Storage.set BLOCKED - not on service domain');
      return;
    }
    if (!isExtensionContextValid()) return;

    try {
      chrome.storage.local.set(data, () => {
        if (chrome.runtime.lastError) return;
        if (callback) callback();
      });
    } catch (e) {
      // Context invalidated
    }
  },

  /**
   * 스토리지에서 데이터 삭제 (서비스 도메인에서만)
   */
  remove: (keys, callback) => {
    if (!isServiceDomain()) {
      console.log('[Auth-Sync] 🛡️ Storage.remove BLOCKED - not on service domain');
      return;
    }
    if (!isExtensionContextValid()) return;

    try {
      chrome.storage.local.remove(keys, () => {
        if (chrome.runtime.lastError) return;
        if (callback) callback();
      });
    } catch (e) {
      // Context invalidated
    }
  },

  /**
   * 스토리지에서 데이터 읽기 (어디서든 허용)
   */
  get: (keys, callback) => {
    if (!isExtensionContextValid()) return;

    try {
      chrome.storage.local.get(keys, callback);
    } catch (e) {
      // Context invalidated
    }
  }
};

// ============================================
// 3. 메인 동기화 로직
// ============================================

/**
 * 인증 상태 동기화 메인 함수
 */
function syncAuthState() {
  // 컨텍스트 유효성 체크
  if (!isExtensionContextValid()) {
    console.warn('[Auth-Sync] Extension context invalidated');
    return;
  }

  // 서비스 도메인이 아니면 아무것도 하지 않음 (기존 스토리지 보존)
  if (!isServiceDomain()) {
    // 외부 사이트에서는 로그만 남기고 종료
    // 스토리지 조작 절대 금지 - 마지막 로그인 상태 유지
    return;
  }

  // ===== 여기부터는 서비스 도메인에서만 실행 =====
  console.log('[Auth-Sync] 🔍 Scanning service domain:', window.location.hostname);

  // 메타 태그 확인
  const metaUserId = document.querySelector('meta[name="lp-user-id"]');
  const metaUserEmail = document.querySelector('meta[name="lp-user-email"]');
  const metaBridgeStatus = document.querySelector('meta[name="lp-bridge-status"]');

  const userId = metaUserId?.getAttribute('content');
  const userEmail = metaUserEmail?.getAttribute('content');
  const isBridgeReady = metaBridgeStatus?.getAttribute('content') === 'ready';

  // 케이스 1: 사용자 정보 발견 → 스토리지에 저장 (로그인 상태)
  if (userId && userEmail) {
    secureStorage.set({
      last_logged_in_user_id: userId,
      last_logged_in_user_email: userEmail,
      last_sync_timestamp: Date.now()
    }, () => {
      console.log('%c [Auth-Sync] ✅ 로그인 동기화 완료: ' + userEmail + ' ',
        'background: #34C759; color: #fff; font-weight: bold;');
    });
    return;
  }

  // 케이스 2: Bridge가 준비되었지만 사용자 정보 없음 → 로그아웃 감지
  if (isBridgeReady && !userId) {
    console.log('[Auth-Sync] 🔄 Bridge ready but no user - checking for logout...');

    secureStorage.remove([
      'last_logged_in_user_id',
      'last_logged_in_user_email',
      'last_sync_timestamp'
    ], () => {
      console.log('%c [Auth-Sync] 🚪 로그아웃 감지 - 인증 정보 삭제됨 ',
        'background: #FF3B30; color: #fff; font-weight: bold;');
    });
    return;
  }

  // 케이스 3: Bridge가 아직 로딩 중 → 아무것도 하지 않음 (기존 상태 유지)
  if (!isBridgeReady) {
    console.log('[Auth-Sync] ⏳ Bridge not ready yet - preserving current state');
    return;
  }
}

// ============================================
// 4. 이벤트 리스너 및 실행
// ============================================

// 서비스 도메인에서만 이벤트 리스너 등록
if (isServiceDomain()) {
  console.log('%c [Auth-Sync v4.0] 🚀 Initialized on service domain ',
    'background: #007AFF; color: #fff; font-weight: bold;');

  // 1. 페이지 로드 시 즉시 실행
  syncAuthState();

  // 2. 주기적 확인 (2초마다) - Clerk 인증 지연 대응
  const authInterval = setInterval(syncAuthState, 2000);

  // 3. DOM 변경 감지 (SPA 페이지 전환 대응)
  const observer = new MutationObserver(() => {
    syncAuthState();
  });

  observer.observe(document.documentElement, {
    childList: true,
    subtree: true
  });

  // 4. 윈도우 포커스 시 재동기화
  window.addEventListener('focus', () => {
    console.log('[Auth-Sync] 👁️ Tab focused - re-syncing');
    syncAuthState();
  });

  // 5. 페이지 언로드 시 정리
  window.addEventListener('unload', () => {
    clearInterval(authInterval);
    observer.disconnect();
  });

} else {
  // 외부 도메인에서는 로그만 출력
  console.log('%c [Auth-Sync v4.0] 💤 External domain - auth state preserved ',
    'background: #8E8E93; color: #fff;');
}
