export {
  CREATOR_TOOLS, PLANET_PRESETS, SURFACE_OPTS, TREE_SPECIES_OPTS, WATER_PRESET_OPTS,
  buildPlanetCardsHtml, type CreatorToolSpec
} from './CreatorPanelOptions.ts';

export function buildCreatorPanelHtml(isFa: boolean): string {
  return `
    <div class="m3-cr-head">
      <strong>🛠️ ${isFa ? 'بازرس استودیو M3' : 'Studio Inspector M3'}</strong>
      <button type="button" class="hp-close" data-act="close">✕</button>
    </div>
    <div class="m3-cr-tabs">
      <button type="button" class="m3-tab active" data-tab="brush">🖌️ ${isFa ? 'قلم' : 'Brush'}</button>
      <button type="button" class="m3-tab" data-tab="space">🪐 ${isFa ? 'منظومه' : 'Planets'}</button>
      <button type="button" class="m3-tab" data-tab="file">🤖 ${isFa ? 'ذخیره / AI' : 'Save / AI'}</button>
    </div>
    <div class="m3-cr-body" data-pane="brush">
      <div class="cr-readout" data-el="cursorBadge">${isFa ? 'نشانگر روی زمین آماده اسکلپت و ریختن آب' : 'Hover terrain to sculpt or pour water'}</div>
      <div class="cr-toggle-line"><span>${isFa ? 'حالت اجرا' : 'Stroke Mode'}</span><button type="button" class="m3-chip-btn primary" data-act="holdToggle"></button></div>
      <div class="cr-subcard" data-sec="targetY">
        <div class="cr-toggle-line">
          <label><input type="checkbox" data-el="lockY" /> ${isFa ? 'قفل ارتفاع هدف (Y)' : 'Lock Target Y'}</label>
          <div class="cr-inline-acts">
            <input type="number" class="m3-mini-num" data-el="targetYIn" value="10" min="-100" max="350" step="1" />
            <button type="button" class="m3-chip-btn" data-act="pickY" title="${isFa ? 'برداشت ارتفاع فعلی' : 'Sample Y'}">📍</button>
          </div>
        </div>
      </div>
      <div class="cr-subcard" data-sec="biome" style="display:none"><div class="st-sub">${isFa ? 'انتخاب جنس سطح:' : 'Surface Material:'}</div><div class="cr-biome-grid" data-el="biomeRow"></div></div>
      <div class="cr-subcard" data-sec="water" style="display:none">
        <div class="st-sub">${isFa ? 'فیزیک و نوع آب (ریختن در گودال و شیب):' : 'Water Basin Physics & Preset:'}</div>
        <div class="hp-chips" data-el="waterPresetRow"></div>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'ارتفاع موج' : 'Wave Height'}</span><span class="hp-val" data-el="wHVal">1.0</span></div><input type="range" min="0" max="2.5" step="0.1" value="1.0" data-el="wHSlider" /></label>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'سرعت جریان/موج' : 'Wave Speed'}</span><span class="hp-val" data-el="wSVal">1.0</span></div><input type="range" min="0.1" max="2.5" step="0.1" value="1.0" data-el="wSSlider" /></label>
        <div class="cr-color-pair">
          <label>${isFa ? 'کم‌عمق' : 'Shallow'} <input type="color" data-el="wShallowIn" value="#19c8d8" /></label>
          <label>${isFa ? 'عمیق/زیرآب' : 'Deep'} <input type="color" data-el="wDeepIn" value="#053a7a" /></label>
        </div>
      </div>
      <div class="cr-subcard" data-sec="foliage" style="display:none">
        <div class="st-sub">${isFa ? 'قلم کاشت جنگل و درخت:' : 'Forest Scatter Brush:'}</div>
        <div class="cr-biome-grid" data-el="treeSpeciesRow"></div>
        <div class="cr-toggle-line"><label><input type="checkbox" data-el="eraseTrees" /> ${isFa ? 'حالت پاک‌کردن درخت‌ها' : 'Erase Trees'}</label></div>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'تراکم درخت' : 'Density'}</span><span class="hp-val" data-el="densVal">0.65</span></div><input type="range" min="0.2" max="1" step="0.05" value="0.65" data-el="densSlider" /></label>
      </div>
      <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'شعاع قلم / محدوده' : 'Brush Radius'}</span><span class="hp-val" data-el="radVal">20m</span></div><input type="range" min="4" max="250" step="2" value="20" data-el="radSlider" /></label>
      <div class="hp-chips">
        <button type="button" class="hp-chip" data-rad="12">12m</button><button type="button" class="hp-chip" data-rad="32">32m</button>
        <button type="button" class="hp-chip" data-rad="80">80m</button><button type="button" class="hp-chip" data-rad="160">160m</button>
      </div>
      <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'قدرت / دبی ریختن' : 'Strength / Flow'}</span><span class="hp-val" data-el="strVal">4</span></div><input type="range" min="0.5" max="80" step="0.5" value="4" data-el="strSlider" /></label>
      <label class="hp-row" data-sec="softRow"><div class="hp-row-head"><span>${isFa ? 'نرمی لبه' : 'Softness'}</span><span class="hp-val" data-el="softVal">0.75</span></div><input type="range" min="0.1" max="1" step="0.05" value="0.75" data-el="softSlider" /></label>
      <p class="wp-hint" data-el="copyInfo"></p>
    </div>
    <div class="m3-cr-body" data-pane="space" style="display:none">
      <button type="button" class="m3-btn primary" data-act="spaceBtn">🚀 ${isFa ? 'نمای منظومه فضا [G]' : 'Toggle Space View [G]'}</button>
      <div class="st-sub">${isFa ? 'سیاره‌های منظومه (فوکوس یا ورود سریع):' : 'Solar System Planets:'}</div>
      <div class="cr-planet-list" data-el="planetList"></div>
      <div class="cr-subcard">
        <div class="cr-row"><label>${isFa ? 'بافت سطح سیاره فعال:' : 'Active Surface:'}</label><select data-el="presetSel"></select></div>
        <div class="cr-inline-acts">
          <button type="button" class="m3-chip-btn primary" style="flex:1" data-act="bringEarth">🌍 ${isFa ? 'کپی زمین مپ اصلی (Earth)' : 'Load Earth Terrain'}</button>
          <button type="button" class="m3-chip-btn" data-act="cloneActive">📋 ${isFa ? 'کپی سیاره' : 'Clone'}</button>
        </div>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'جاذبه سیاره' : 'Gravity (m/s²)'}</span><span class="hp-val" data-el="gravVal">-9.81</span></div><input type="range" min="-30" max="-0.5" step="0.01" value="-9.81" data-el="gravSlider" /></label>
        <div class="hp-chips">
          <button type="button" class="hp-chip" data-grav="-1.62">${isFa ? 'ماه' : 'Moon'}</button><button type="button" class="hp-chip" data-grav="-3.72">${isFa ? 'مریخ' : 'Mars'}</button>
          <button type="button" class="hp-chip" data-grav="-9.81">${isFa ? 'زمین' : 'Earth'}</button><button type="button" class="hp-chip" data-grav="-20">${isFa ? 'سنگین' : 'Heavy'}</button>
        </div>
      </div>
      <div class="cr-subcard">
        <div class="st-sub">${isFa ? 'ساخت سیاره جدید با پیش‌نمایش فضایی:' : 'New Planet (Live Space Preview):'}</div>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'فاصله مداری از مرکز' : 'Orbit Distance'}</span><span class="hp-val" data-el="distVal">1600m</span></div><input type="range" min="600" max="4500" step="100" value="1600" data-el="distSlider" /></label>
        <label class="hp-row"><div class="hp-row-head"><span>${isFa ? 'شعاع کُره سیاره' : 'Globe Radius'}</span><span class="hp-val" data-el="gRadVal">110m</span></div><input type="range" min="50" max="220" step="5" value="110" data-el="gRadSlider" /></label>
        <div class="cr-new-planet"><input type="text" data-el="planetName" placeholder="${isFa ? 'نام سیاره...' : 'Planet name...'}" /><select data-el="newPresetSel"></select><input type="color" data-el="planetColor" value="#38bdf8" /></div>
        <button type="button" class="m3-btn tonal" data-act="addPlanet">➕ ${isFa ? 'ساخت و ورود به سیاره' : 'Create & Enter Planet'}</button>
      </div>
    </div>
    <div class="m3-cr-body" data-pane="file" style="display:none">
      <div class="cr-readout" data-el="sizeBadge">JSON: ~0 KB (SW3 Packed)</div>
      <div class="cr-ai-status" data-el="aiStatusBox">
        <span data-el="aiStatusText">🤖 ${isFa ? 'آماده شروع: Magic Prompt را کپی و در چت AI پیست کنید' : 'Ready: Copy Magic Prompt into a new AI chat'}</span>
        <div class="cr-inline-acts" data-el="aiDupRow" style="display:none;margin-top:6px">
          <button type="button" class="m3-chip-btn warn" style="flex:1" data-act="forceApplyAi">🔁 ${isFa ? 'مطمئنم، مجدد اجرا کن' : 'Yes, Re-Apply'}</button>
          <button type="button" class="m3-chip-btn" data-act="clearAiBox">🧹 ${isFa ? 'لغو' : 'Clear'}</button>
        </div>
      </div>
      <div class="cr-file-grid">
        <div class="cr-inline-acts">
          <button type="button" class="m3-btn primary" style="flex:2" data-act="copyAi">🤖 ${isFa ? 'کپی Magic Prompt چت جدید' : 'Copy AI Magic Prompt'}</button>
          <button type="button" class="m3-btn tonal" style="flex:1" data-act="copyState">📊 ${isFa ? 'وضعیت مپ' : 'Copy State'}</button>
        </div>
      </div>
      <div class="cr-subcard cr-ai-out-wrap" data-el="aiOutWrap" style="display:none">
        <div class="cr-ai-toolbar">
          <strong class="st-sub" style="margin:0" data-el="aiOutTitle"></strong>
          <div class="cr-inline-acts">
            <button type="button" class="m3-chip-btn primary" data-act="copyOutBox">📋 ${isFa ? 'کپی دستی' : 'Copy'}</button>
            <button type="button" class="m3-chip-btn" data-act="closeOutBox">✕</button>
          </div>
        </div>
        <textarea class="cr-ai-box cr-ai-out" rows="3" readonly data-el="aiOutBox" spellcheck="false"></textarea>
      </div>
      <div class="cr-subcard">
        <div class="cr-ai-toolbar">
          <span class="st-sub" style="margin:0">${isFa ? 'ورودی دستور AI:' : 'Paste AI Ops:'}</span>
          <div class="cr-inline-acts">
            <button type="button" class="m3-chip-btn" data-act="pasteAi">📋 ${isFa ? 'پیست' : 'Paste'}</button>
            <button type="button" class="m3-chip-btn" data-act="copyInBox">📄 ${isFa ? 'کپی' : 'Copy'}</button>
            <button type="button" class="m3-chip-btn" data-act="clearAiBox">🧹</button>
          </div>
        </div>
        <textarea class="cr-ai-box" rows="4" data-el="aiJsonIn" spellcheck="false" autocomplete="off" placeholder='@@WORLD preset=rolling g=-9.81\nridge -120,-140 > 0,-120 > 120,-145 w=55 h=48\nlake 0,-40 r=42 d=3.5\n@@END'></textarea>
        <button type="button" class="m3-btn primary" data-act="applyAi">⚡ ${isFa ? 'اجرا / پاسخ درخواست AI' : 'Apply Ops / Run Ask'}</button>
      </div>
      <div class="cr-file-grid">
        <button type="button" class="m3-btn tonal" data-act="saveNow">💾 ${isFa ? 'ذخیره در مرورگر' : 'Save Browser'}</button>
        <div class="cr-inline-acts">
          <button type="button" class="m3-btn tonal" style="flex:1" data-act="importJson">📂 ${isFa ? 'بازکردن JSON' : 'Load'}</button>
          <button type="button" class="m3-btn tonal" style="flex:1" data-act="exportJson">📤 ${isFa ? 'دانلود فشرده JSON' : 'Export JSON'}</button>
        </div>
      </div>
      <div class="cr-subcard">
        <div class="st-sub">${isFa ? 'مدیریت پاکسازی سریع این سیاره:' : 'Quick Planet Cleanup:'}</div>
        <div class="cr-inline-acts">
          <button type="button" class="m3-chip-btn" style="flex:1" data-act="clearWater">💧 ${isFa ? 'تخلیه کل آب' : 'Clear Water'}</button>
          <button type="button" class="m3-chip-btn" style="flex:1" data-act="clearTrees">🌲 ${isFa ? 'حذف درخت‌ها' : 'Clear Trees'}</button>
        </div>
        <div class="cr-inline-acts">
          <button type="button" class="m3-btn tonal" style="flex:1" data-act="clear">↩️ ${isFa ? 'حذف ویرایش قلم' : 'Reset Edits'}</button>
          <button type="button" class="m3-btn danger" style="flex:1" data-act="clearFlat">🧹 ${isFa ? 'صاف و خالی کامل' : 'Wipe Flat'}</button>
        </div>
      </div>
    </div>
    <input type="file" accept=".json,application/json" data-el="fileIn" style="display:none" />
  `;
}