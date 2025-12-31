// ==========================================
// LinkPitch Chrome Extension - popup.js v4.0
// v4.0 변경사항:
// - 스토리지 우선 로드: 현재 탭에 관계없이 저장된 인증 정보 즉시 표시
// - 디버깅 로그 강화
// ==========================================

const WEBHOOK_URL = "https://n8n.linkpitch.co.kr/webhook-test/analyze-url";
const OUTPUT_WIDTH = 1600;
const MAX_HEIGHT = 32000;

// [보존] UUID 생성 함수
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// [보존] Helper Functions
function base64ToBlob(base64, mimeType = "image/png") {
  const byteCharacters = atob(base64);
  const byteNumbers = new Array(byteCharacters.length);
  for (let i = 0; i < byteCharacters.length; i++) {
    byteNumbers[i] = byteCharacters.charCodeAt(i);
  }
  const byteArray = new Uint8Array(byteNumbers);
  return new Blob([byteArray], { type: mimeType });
}

const randomSleep = (min, max) => {
  const delay = Math.floor(Math.random() * (max - min + 1) + min);
  return new Promise(resolve => setTimeout(resolve, delay));
};

document.addEventListener("DOMContentLoaded", () => {
  const captureBtn = document.getElementById("captureBtn");
  const statusIndicator = document.getElementById("status");
  const statusText = statusIndicator.querySelector(".status-text");
  
  // Elements Reference
  const companyNameInput = document.getElementById("companyName");
  const ctaUrlInput = document.getElementById("ctaUrl");
  const keyWeaponInput = document.getElementById("keyWeapon");
  const brandTierSelect = document.getElementById("brandTier");
  const currentCvrInput = document.getElementById("currentCvr");
  const visitorsInput = document.getElementById("monthlyVisitors");
  const isHomeShoppingCheck = document.getElementById("isHomeShopping");
  const saveMsg = document.getElementById("saveMsg");
  const currentUserDisplay = document.getElementById("currentUserDisplay"); // 유저 정보 표시 영역

  // [v4.0] 스토리지 우선 로드 - 현재 탭과 무관하게 저장된 인증 정보 표시
  const updateUserIdDisplay = () => {
    console.log('[Popup] 🔄 Loading auth state from storage...');

    chrome.storage.local.get(
      ["last_logged_in_user_id", "last_logged_in_user_email", "last_sync_timestamp"],
      (res) => {
        // 스토리지 읽기 에러 체크
        if (chrome.runtime.lastError) {
          console.error('[Popup] Storage read error:', chrome.runtime.lastError);
          currentUserDisplay.textContent = "오류 발생";
          currentUserDisplay.style.color = "#FF453A";
          return;
        }

        console.log('[Popup] Storage data:', {
          hasEmail: !!res.last_logged_in_user_email,
          hasId: !!res.last_logged_in_user_id,
          lastSync: res.last_sync_timestamp
            ? new Date(res.last_sync_timestamp).toLocaleString()
            : 'never'
        });

        if (res.last_logged_in_user_email) {
          // 이메일이 있으면 이메일 전체 표시
          currentUserDisplay.textContent = res.last_logged_in_user_email;
          currentUserDisplay.style.color = "#FFD60A";
          console.log('[Popup] ✅ Logged in as:', res.last_logged_in_user_email);
        } else if (res.last_logged_in_user_id) {
          // 이메일이 없고 ID만 있으면 ID 앞부분 표시
          currentUserDisplay.textContent = res.last_logged_in_user_id.substring(0, 8) + "...";
          currentUserDisplay.style.color = "#FFD60A";
          console.log('[Popup] ✅ Logged in (ID only):', res.last_logged_in_user_id.substring(0, 8));
        } else {
          currentUserDisplay.textContent = "로그인 필요";
          currentUserDisplay.style.color = "#FF453A";
          console.log('[Popup] ❌ No auth data in storage - login required');
        }
      }
    );
  };

  // 초기 실행 시 유저 정보 표시 업데이트
  updateUserIdDisplay();

  // [UPDATED] 상담 URL 및 회사 이름 영구 기억 (나머지는 초기화)
  chrome.storage.local.get(["savedCtaUrl", "savedCompanyName"], (res) => {
    if (res.savedCtaUrl) {
      ctaUrlInput.value = res.savedCtaUrl;
    }
    if (res.savedCompanyName) {
      companyNameInput.value = res.savedCompanyName;
    }
  });

  // [UPDATED] 고정 정보(URL, 회사명) 입력 시 자동 저장
  const savePermanentData = () => {
    chrome.storage.local.set({ 
      savedCtaUrl: ctaUrlInput.value.trim(),
      savedCompanyName: companyNameInput.value.trim() 
    }, () => {
      if (saveMsg) {
        saveMsg.style.display = "block";
        setTimeout(() => { if(saveMsg) saveMsg.style.display = "none"; }, 1500);
      }
    });
  };

  ctaUrlInput.addEventListener("input", savePermanentData);
  companyNameInput.addEventListener("input", savePermanentData);

  // 상태 업데이트 함수
  function updateStatus(state, message) {
    statusIndicator.classList.remove("processing", "error", "success", "ready");
    if (state === "processing") statusIndicator.classList.add("processing");
    if (state === "error") statusIndicator.classList.add("error");
    if (state === "success") statusIndicator.classList.add("success");
    if (state === "ready") statusIndicator.classList.add("ready");
    statusText.textContent = message;
  }

  // [보존] Step 1: UI Clean-up
  async function hideFixedElements(tabId) {
    updateStatus("processing", "페이지 최적화 중");
    await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        const ids = ["_productFloatingTab", "header", "footer", "gnb", "toolbar", "snb"];
        ids.forEach(id => { const el = document.getElementById(id); if(el) el.remove(); });
        
        const classesToRemove = ['.oUCW3BabTV', '.RZMVNu9ZIb', '.lYwQb2eTle'];
        classesToRemove.forEach(className => {
            const elements = document.querySelectorAll(className);
            elements.forEach(el => el.remove());
        });

        const css = `
          .oUCW3BabTV, .RZMVNu9ZIb, .lYwQb2eTle,
          ._aqhc8ZfaF, #_productFloatingTab, header, nav, footer, 
          div[class*="header"], div[class*="nav"], div[class*="gnb"], div[class*="footer"], 
          div[class*="floating"], [style*="position: fixed"], [style*="position: sticky"] 
          { display: none !important; opacity: 0 !important; pointer-events: none !important; } 
          html, body { overflow: hidden !important; scroll-behavior: auto !important; }
        `;
        const style = document.createElement("style");
        style.appendChild(document.createTextNode(css));
        document.head.appendChild(style);
      },
    });
    await randomSleep(300, 500);
  }

  // [보존] Step 2: Image Lazy-Load Force
  async function preloadImages(tabId) {
    updateStatus("processing", "이미지 로딩 중");
    await chrome.scripting.executeScript({
        target: { tabId },
        func: async () => {
            const totalHeight = document.documentElement.scrollHeight;
            let current = 0;
            const step = window.innerHeight * 1.5; 

            while (current < totalHeight) {
                current += step;
                window.scrollTo(0, current);
                await new Promise(r => setTimeout(r, 100));
            }
            window.scrollTo(0, 0);
            await new Promise(r => setTimeout(r, 800));
        }
    });
  }

  // [보존] Step 3: Get Dimensions
  async function getPageDimensions(tabId) {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        let scrollHeight = document.documentElement.scrollHeight;
        const clientHeight = window.innerHeight;
        
        let closeButton = document.querySelector('button[data-shp-area-id="close"]');
        if (!closeButton) {
            const btns = Array.from(document.querySelectorAll("button"));
            closeButton = btns.find(b => b.textContent.includes("상세정보 접기"));
        }
        if (closeButton) {
          const rect = closeButton.getBoundingClientRect();
          const buttonBottom = window.scrollY + rect.top + rect.height;
          scrollHeight = Math.min(scrollHeight, buttonBottom + 100);
        }
        return { scrollHeight, clientHeight };
      },
    });
    return results[0].result;
  }

  // [보존] Step 4: Scroll & Capture
  async function scrollAndCapture(tabId, dimensions) {
    const { scrollHeight, clientHeight } = dimensions;
    const screenshots = [];
    let currentScroll = 0;
    
    updateStatus("processing", "고해상도 스캔 시작");

    const captureWithRetry = async (retries = 3) => {
        try {
            return await chrome.tabs.captureVisibleTab(null, { format: "png" });
        } catch (err) {
            if (retries > 0 && err.message.includes("MAX_CAPTURE")) {
                await randomSleep(2000, 2500); 
                return await captureWithRetry(retries - 1);
            }
            throw err;
        }
    };

    while (currentScroll < scrollHeight) {
      await chrome.scripting.executeScript({
        target: { tabId },
        args: [currentScroll],
        func: (y) => window.scrollTo(0, y),
      });

      await randomSleep(800, 1000);

      try {
          const screenshot = await captureWithRetry();
          screenshots.push(screenshot);
      } catch (e) { console.error("캡처 실패", e); }

      if (currentScroll + clientHeight >= scrollHeight) break;
      currentScroll += clientHeight;
    }

    await chrome.scripting.executeScript({ target: { tabId }, func: () => window.scrollTo(0, 0) });
    return { screenshots };
  }

  // [보존] Step 5: Stitch Images
  async function stitchImages(captureData) {
    updateStatus("processing", "데이터 분석 및 병합");
    const { screenshots } = captureData;
    if (screenshots.length === 0) throw new Error("캡처된 이미지가 없습니다.");

    const loadedImages = await Promise.all(screenshots.map(base64 => {
        return new Promise((resolve) => { 
          const img = new Image(); 
          img.onload = () => resolve(img); 
          img.src = base64; 
        });
    }));
    
    const realWidth = loadedImages[0].width;
    let totalHeight = 0;
    loadedImages.forEach(img => totalHeight += img.height);
    
    const tempCanvas = document.createElement("canvas");
    tempCanvas.width = realWidth; 
    tempCanvas.height = totalHeight;
    const ctx = tempCanvas.getContext("2d");
    let y = 0;
    loadedImages.forEach(img => { ctx.drawImage(img, 0, y); y += img.height; });
    
    return new Promise((resolve) => {
        const targetWidth = OUTPUT_WIDTH;
        let targetHeight = Math.round((totalHeight * targetWidth) / realWidth);
        if (targetHeight > MAX_HEIGHT) targetHeight = MAX_HEIGHT;
        
        const finalCanvas = document.createElement("canvas");
        finalCanvas.width = targetWidth; 
        finalCanvas.height = targetHeight;
        const finalCtx = finalCanvas.getContext("2d");
        
        finalCtx.imageSmoothingEnabled = true; 
        finalCtx.imageSmoothingQuality = "high";
        
        finalCtx.drawImage(tempCanvas, 0, 0, realWidth, (targetHeight * realWidth) / targetWidth, 0, 0, targetWidth, targetHeight);
        
        const dataUrl = finalCanvas.toDataURL("image/png");
        resolve(dataUrl.split(",")[1]);
    });
  }

  // [보존] Step 6: Send to Webhook (동적 user_id 반영)
  async function sendToWebhook(url, base64Image, formDataValues, dynamicUserId) {
    updateStatus("processing", "전송 중");
    const blob = base64ToBlob(base64Image, "image/png");
    const formData = new FormData();
    const prospectId = generateUUID();
    
    formData.append("data", blob, "capture.png");
    formData.append("pageUrl", url);
    formData.append("user_id", dynamicUserId); // 실제 전송 시에는 UUID(ID) 사용
    formData.append("prospect_id", prospectId);
    
    // [보존] 필드 매핑
    formData.append("company_name", formDataValues.companyName);
    formData.append("is_homeshopping", formDataValues.isHomeShopping.toString());
    formData.append("consultation_url", formDataValues.ctaUrl);
    formData.append("brand_tier", formDataValues.brandTier);
    formData.append("current_cvr", formDataValues.currentCvr);
    formData.append("monthly_visitors", formDataValues.monthlyVisitors);
    formData.append("key_weapon", formDataValues.keyWeapon);
    
    const response = await fetch(WEBHOOK_URL, { method: "POST", body: formData });
    if (!response.ok) throw new Error(`Server Error: ${response.status}`);
    
    chrome.storage.local.set({ 
      lastProspectId: prospectId,
      lastAnalyzedUrl: url,
      lastAnalyzedAt: new Date().toISOString()
    });
  }

  // [보존 및 고도화] Main Execution
  if (captureBtn) {
    captureBtn.addEventListener("click", async () => {
      captureBtn.disabled = true;
      try {
        const formDataValues = {
          companyName: companyNameInput.value.trim(),
          ctaUrl: ctaUrlInput.value.trim(),
          keyWeapon: keyWeaponInput.value.trim(),
          brandTier: brandTierSelect.value,
          currentCvr: currentCvrInput.value.trim(),
          monthlyVisitors: visitorsInput.value.trim(),
          isHomeShopping: isHomeShoppingCheck.checked
        };

        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab?.url) throw new Error("탭 정보를 읽을 수 없습니다.");

        // [고도화] 저장소에서 유저 UUID(ID)를 먼저 가져옵니다.
        updateStatus("processing", "사용자 인증 확인 중");
        const storageData = await chrome.storage.local.get(["last_logged_in_user_id", "last_logged_in_user_email"]);
        let dynamicUserId = storageData.last_logged_in_user_id;

        // [백업] 저장소에 ID가 없으면 현재 탭에서 즉시 스캔 시도 (ID와 Email 모두 스캔)
        if (!dynamicUserId) {
          const authResults = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: () => {
              const metaId = document.querySelector('meta[name="lp-user-id"]');
              const metaEmail = document.querySelector('meta[name="lp-user-email"]');
              return {
                id: metaId ? metaId.getAttribute('content') : null,
                email: metaEmail ? metaEmail.getAttribute('content') : null
              };
            }
          });
          
          const result = authResults[0]?.result;
          if (result && result.id) {
            dynamicUserId = result.id;
            // 스캔된 정보 저장소 최신화
            chrome.storage.local.set({ 
              "last_logged_in_user_id": result.id,
              "last_logged_in_user_email": result.email 
            });
            updateUserIdDisplay(); // UI 즉시 갱신
          }
        }

        // 최종적으로 dynamicUserId(UUID)가 없으면 분석 중단
        if (!dynamicUserId) {
          alert("로그인 정보가 없습니다. 웹 앱(LinkPitch) 탭을 열어 로그인을 먼저 완료해주세요.");
          updateStatus("ready", "분석 준비 완료");
          captureBtn.disabled = false;
          return;
        }

        await hideFixedElements(tab.id);
        await preloadImages(tab.id);
        const dims = await getPageDimensions(tab.id);
        const data = await scrollAndCapture(tab.id, dims);
        const finalImage = await stitchImages(data);
        
        // 전송 시에는 이메일이 아닌 UUID를 dynamicUserId로 보냅니다.
        await sendToWebhook(tab.url, finalImage, formDataValues, dynamicUserId);

        updateStatus("success", "분석 요청 완료");
        setTimeout(() => {
            captureBtn.disabled = false;
            updateStatus("ready", "분석 완료");
            chrome.tabs.reload(tab.id);
        }, 2000);
      } catch (error) {
        console.error(error);
        updateStatus("error", "오류가 발생했습니다.");
        captureBtn.disabled = false;
      }
    });
  }
});