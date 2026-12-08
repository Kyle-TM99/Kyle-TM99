<picture><source media="(prefers-color-scheme: dark)" srcset="assets/masthead-dark.svg"><img src="assets/masthead-light.svg" width="100%" alt="김태민 Kyle Kim. 프로덕트 엔지니어, Java/Spring 백엔드."></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-chron-dark.svg"><img src="assets/sec-chron-light.svg" width="100%" alt="회사와 프로젝트"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/chronicle-dark.svg"><img src="assets/chronicle-light.svg" width="100%" alt="어느 회사에서 무엇을 만들었나. 굳센에서 강의·전자책 커머스와 인사 업무 자동화, 베오에서 셀러 KPI 플랫폼과 크롬 확장, 바로인터랙티브에서 멀티테넌트 B2B SaaS, 사내 ERP와 메신저, 신규 SaaS. 외주로 세무회계 현, 개인으로 PlanFlow, kyle-story, devrun, AI Session, 한양."></picture>

세 회사에서 제품 일곱 개를 만들었고, 회사 밖에서는 외주 하나와 개인 프로젝트 다섯을 만들었다. 지금은 바로인터랙티브에서 5인 팀 신규 SaaS의 PL·PM이고, 전 직원이 쓰는 사내 ERP와 메신저를 운영한다.

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/lead-dark.svg"><img src="assets/lead-light.svg" width="100%" alt="대표 사례, 성능. 10초 걸리던 조회, 1초 아래로. 고치기 전 10.1초 가운데 DB 구간 9.18초, 고친 뒤 1초 아래."></picture>

<table><tr>
<td width="50%" valign="top">
<p><b>문제</b>&nbsp; 운영에서 광역 시세 목록 응답이 약 10초 걸렸다. 가장 의심되던 상관 서브쿼리를 고치자 로컬에서는 5.3초가 1.1초로 줄었다. 운영은 그대로였다.</p>
<p><b>원인</b>&nbsp; Server-Timing으로 구간을 나누고 SQL 경로에 라벨을 붙였다. DB 구간이 9.18초, SQL은 한 번이었다. 고객사가 기준 연식을 설정하면 롤업을 쓰지 못하고 원본 전체를 실시간 집계하는 경로를 타고 있었다. 고친 서브쿼리는 이 경로에서 쓰이지도 않았다.</p>
</td>
<td width="50%" valign="top">
<p><b>해결</b>&nbsp; 순위와 페이지, 커서는 롤업으로 정하고, 화면에 보일 대표 표본 최대 11개만 기준 연식으로 다시 조회했다. 응답 캐시는 신선도가 달라져 채택하지 않았다.</p>
<p><b>그 뒤</b>&nbsp; 다음 날 다른 쿼리에 추론으로 인덱스를 넣었다가 또 빗나갔다. 운영 EXPLAIN ANALYZE로 노드별 비용을 잰 뒤 다시 써서 726ms를 378ms로 줄였다. 그 뒤로는 측정 없이 인덱스를 넣지 않는다.</p>
<p><a href="https://kyle-story.vercel.app/work/car-lease-saas">글 읽기 · 멀티테넌트 B2B SaaS</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-baro-dark.svg"><img src="assets/sec-baro-light.svg" width="100%" alt="바로인터랙티브"></picture>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/bytes-dark.svg"><img src="assets/bytes-light.svg" width="100%" alt="STOMP 프레임의 끝. 보낸 프레임 66바이트, 받은 프레임 65바이트."></picture>
<h3>메신저를 끊은 1바이트</h3>
<p>같은 서버에 같은 코드로 붙는데 Android 앱의 메신저만 사유 없이 끊겼다. 서버 로그는 비어 있었다.</p>
<p>끊기는 시각은 로드밸런서 유휴 시간 60초였고, 이를 늘리자 프록시의 90초를 따라갔다. 요청이 안 닿는 것이 아니라 서버가 무언가를 기다린다는 뜻이었다. 백엔드, 프록시 둘, 로드밸런서에 하나씩 직접 붙어 서버와 인프라를 하나씩 제외했다.</p>
<p>원인은 React Native 브리지였다. 문자열을 넘기며 프레임 끝의 NULL을 잘랐고, 서버는 끝나지 않은 프레임을 기다렸다. 프레임을 바이너리로 보내도록 고쳤다.</p>
<p><a href="https://kyle-story.vercel.app/work/internal-messenger">글 읽기 · 실시간 메신저</a></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/race-dark.svg"><img src="assets/race-light.svg" width="100%" alt="두 승인 요청의 경합. 하나는 200, 하나는 409."></picture>
<h3>동시에 눌러도 승인은 한 번</h3>
<p>전자결재에서 승인, 반려, 회수가 동시에 들어오면 다음 결재자에게 알림이 두 번 가거나 회차가 두 개 생길 수 있었다. 기존 테스트는 한 트랜잭션 안이거나 mock이라 경합이 일어나지 않았다.</p>
<p>행 잠금은 잠글 행이 없는 경우를 막지 못했고, @Version은 조건부 UPDATE와 함께 쓰면 버전이 한 번 더 올랐다. 그래서 모든 상태 전이를 조건부 UPDATE로 처리했다. 진 요청은 0행 갱신이라 409를 받는다.</p>
<p>스레드 2개를 실제로 띄우는 경합 테스트 7종이 이를 지킨다. 같은 승인 두 번, 승인과 반려, 달이 바뀌는 순간의 동시 채번까지 본다.</p>
<p><a href="https://kyle-story.vercel.app/work/internal-erp">글 읽기 · 사내 ERP</a></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/timeline-dark.svg"><img src="assets/timeline-light.svg" width="100%" alt="장애에서 복구까지 약 9시간. 18:20 시작, 03:10 복구."></picture>
<h3>9시간 로그인 장애가 바꾼 배포 순서</h3>
<p>새 인증 설정이 운영 백엔드에 없는 API를 호출해 로그인이 401로 막혔다. 그 API가 든 새 백엔드는 스키마 검증에 실패해 뜨지 못했고, blue/green은 이전 버전을 유지하고 있었다. 자동 롤백은 정상이었지만 인증 서버와 백엔드의 버전이 어긋났다.</p>
<p>하나를 고치면 다음 불일치에서 다시 멈췄다. 운영 스키마를 로컬에 재현해 남은 불일치를 한 번에 확인하고 배포했다.</p>
<p>지금은 운영 스키마 위에 새 마이그레이션을 얹어 부팅해 보는 검사가 배포 필수 조건이다. 새 인증 설정은 그것을 받는 백엔드가 뜬 뒤에 넣는다.</p>
<p><a href="https://kyle-story.vercel.app/work/zero-downtime-deploy">글 읽기 · 무중단 배포</a></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/span-dark.svg"><img src="assets/span-light.svg" width="100%" alt="운영 마이그레이션이 돌지 않은 127일."></picture>
<h3>넉 달 동안 아무도 몰랐던 마이그레이션</h3>
<p>같은 상대와의 1:1 대화방이 두 개씩 생겼다. 앱이 같은 요청을 7~14ms 간격으로 두 번 보냈는데, 이를 막을 UNIQUE 제약이 운영 DB에 없었다.</p>
<p>Spring Boot 4의 Flyway 스타터 의존성을 빠뜨려 127일 동안 운영 마이그레이션이 한 번도 돌지 않았고, 오류도 나지 않았다. 내 실수였다.</p>
<p>기준선을 고정하고 새 마이그레이션부터 적용했다. 17쌍은 데이터를 옮긴 뒤 병합했다. 지금은 Flyway 설정과 운영 스키마 대조를 CI가 매번 확인한다.</p>
<p><a href="https://kyle-story.vercel.app/work/internal-messenger">글 읽기 · 실시간 메신저</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-ops-dark.svg"><img src="assets/sec-ops-light.svg" width="100%" alt="배포 · 신규 제품"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/deploy-dark.svg"><img src="assets/deploy-light.svg" width="100%" alt="배포 잡 228회. 새 버전으로 전환 217회, 서버 단계 실패 11회는 이전 버전이 계속 서비스했다."></picture>

### 배포 228회, 실패한 11회는 이전 버전이 받아냈다

사내 ERP는 서버 한 대에서 nginx blue/green으로 배포한다. 2026년 7월 첫 무중단 배포 이후 배포 잡 228회 가운데 서버 단계 실패가 11회 있었고, 그때마다 이전 버전이 서비스를 이어 갔다. 배포 전 자동 검사는 운영에 나가기 전에 실행 103건을 멈췄다. 신규 SaaS는 gitleaks로 시크릿 커밋을, B2B SaaS는 Trivy로 취약한 이미지를 배포 전에 막는다. <a href="https://kyle-story.vercel.app/work/zero-downtime-deploy">글 읽기 · 서버 한 대 무중단 배포와 CI 관문</a>

<table><tr>
<td width="50%" valign="top">

<h3>사내 AI 검색, 엿새 만에 직원 공개</h3>
<p>전사 검색이 없고, 30일 사용 기록상 매일 열리는 화면이 메신저와 근태뿐이라는 문제에서 출발했다. 성공 기준을 숫자로 먼저 정한 기획서를 썼다.</p>
<p>프롬프트 주입으로도 남의 기록이 모델에 닿지 않도록 요청 시점에 권한을 본인 범위로 줄인다. 공격 질문 65문항을 CI에서 검사한다.</p>
<p><a href="https://kyle-story.vercel.app/work/internal-ai-assistant">글 읽기 · 권한을 지키는 RAG 사내 AI</a></p>
</td>
<td width="50%" valign="top">

<h3>신규 SaaS, 5인 팀의 PL · PM</h3>
<p>기획서와 5단계 로드맵, 단계별 통과 기준을 썼다. 8월 방향 전환 때는 배분 엔진을 범위에서 빼고 조직 모델을 3계층에서 2계층으로 줄였다.</p>
<p>문의와 개인정보, outbox를 한 트랜잭션에 기록하고 커밋 뒤에만 200을 돌려준다. 개인정보 타입이 로그에 들어가면 빌드가 실패한다. 모듈 경계는 ArchUnit 규칙 21개가 검사한다.</p>
<p><a href="https://kyle-story.vercel.app/work/landing-crm">글 읽기 · 랜딩 에디터 + CRM</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-prev-dark.svg"><img src="assets/sec-prev-light.svg" width="100%" alt="베오 · 굳센"></picture>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/kpi-dark.svg"><img src="assets/kpi-light.svg" width="100%" alt="엑셀 원본에서 KPI 8종 대시보드로."></picture>
<h3>베오: 계산 규칙을 함수 단위로 옮기다</h3>
<p>교육사업팀에서 개발과 교육사업 PM을 겸했다. 셀러 교육·분석 플랫폼을 혼자 개발했다.</p>
<p>셀러 KPI 플랫폼의 Spring 판을 만들며 Django 판의 계산 규칙을 함수 단위로 옮기고, 반올림과 0 나눗셈까지 맞췄다. KPI 8종 대시보드와 크롬 확장 2종(광고 캠페인 추출, 검색어 수집)으로 수집을 자동화했다.</p>
<p>PM으로는 광고 성과 지표를 분석하고, 결제 흐름 화면을 개선하고, 강사 섭외와 검증 절차를 설계했다.</p>
<p><a href="https://kyle-story.vercel.app/work/seller-kpi">셀러 KPI 플랫폼</a> · <a href="https://kyle-story.vercel.app/work/seller-extensions">데이터 수집 확장</a></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/pay-dark.svg"><img src="assets/pay-light.svg" width="100%" alt="PG 재조회로 결제 상태, 주문번호, 금액, DB 가격을 대조한 뒤 한 트랜잭션으로 저장."></picture>
<h3>굳센: 들어온 결제를 서버가 다시 잰다</h3>
<p>개발 조직이 없던 회사의 유일한 개발자였다. 강의·전자책 커머스를 설계부터 배포까지 맡았고, 퇴사할 때 인수인계서를 남겼다.</p>
<p>PG 재조회로 결제 상태, 주문번호, 금액, DB 가격을 대조한 뒤 결제와 구매 이력, 판매 수를 한 트랜잭션으로 저장한다. 모바일 결제는 리다이렉트로 돌아와 콜백이 오지 않아, 서버가 주문의 상품 정보로 기대 금액을 계산해 검증한다.</p>
<p>인사팀의 반복 업무는 Python 도구 3종(채용 공고 관리, 프리랜서 온보딩, SNS 계정 모니터링)으로 자동화했다.</p>
<p><a href="https://kyle-story.vercel.app/work/course-commerce">강의 커머스</a> · <a href="https://kyle-story.vercel.app/work/hr-automation">업무 자동화</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-side-dark.svg"><img src="assets/sec-side-light.svg" width="100%" alt="외주 · 개인"></picture>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/hyuntax-dark.svg"><img src="assets/hyuntax-light.svg" width="100%" alt="위는 손님이 보는 공개 홈페이지, 아래는 직원용 CRM, 둘이 한 DB를 쓴다."></picture>
<h3>세무회계 사무소의 홈페이지와 CRM을 한 DB로</h3>
<p>세무회계 현의 공개 홈페이지와 직원용 CRM을 기획부터 개발, 운영까지 혼자 맡았다. 손님이 남긴 상담 신청이 직원 화면의 고객과 일정으로 이어진다.</p>
<p>AWS 리소스 16개를 CloudFormation으로 구성했고, 검사를 통과한 이미지만 운영에 배포한다.</p>
<p><a href="https://kyle-story.vercel.app/work/hyuntax">글 읽기 · 세무회계 현</a></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/hanyang-dark.svg"><img src="assets/hanyang-light.svg" width="100%" alt="1907년 무렵의 경복궁을 여럿이 함께 걷는다. 광화문 앞 장터에서 경회루까지."></picture>
<h3>1907년 무렵의 경복궁을 함께 걷는다</h3>
<p>한양은 여럿이 함께 걷는 3D 웹이다(Three.js, WebSocket). 광화문 앞 장터에서 출발해 경회루까지 걷는다. 지금 만드는 중이다.</p>
<p>그 밖에 해커톤에 출품한 뒤 다섯 달 운영한 협업 서비스 <a href="https://kyle-story.vercel.app/work/planflow">PlanFlow</a>(운영 배포 180회), 개발 서버 포트 관리 앱 <a href="https://kyle-story.vercel.app/work/devrun">devrun</a>, AI 코딩 세션 상태 위젯 <a href="https://kyle-story.vercel.app/work/ai-session-widget">AI Session</a>, 이 글들이 실린 사이트 <a href="https://kyle-story.vercel.app/work/kyle-story">kyle-story</a>를 만들었다.</p>
<p><a href="https://kyle-story.vercel.app/work/hanyang">글 읽기 · 한양</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-opinion-dark.svg"><img src="assets/sec-opinion-light.svg" width="100%" alt="일하는 방식"></picture>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/gate-dark.svg"><img src="assets/gate-light.svg" width="100%" alt="AI가 쓴 코드도 사람 코드와 같은 CI 관문을 지난다. 배포 전에 멈춘 실행 103건."></picture>
<h3>AI가 쓴 코드도 같은 문을 지난다</h3>
<p>한 사람이 넓은 범위를 맡을 수 있는 것은 AI 코딩 에이전트(Claude Code, Codex) 덕분이다. 다만 실패를 프롬프트를 더 세게 써서 고치지 않는다. 피드백 루프로 고친다.</p>
<p>불변식은 ArchUnit 규칙과 lint 금지 규칙, verify 명령으로 기계가 강제한다. 코드를 만든 에이전트가 스스로 합격을 주지 못하도록 평가 관문을 따로 뒀다.</p>
<p>에이전트로 전체 코드를 점검해 이미 운영에 나가 있던 치명 결함 5건을 코드로 확인하고 고쳤다.</p>
<p><a href="https://kyle-story.vercel.app/about">이력서 · AI 도구 활용</a></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/career-dark.svg"><img src="assets/career-light.svg" width="100%" alt="걸어온 길. 2024.08 자바 백엔드 과정, 2025.03 굳센, 2025.07 베오, 2025.12 바로인터랙티브."></picture>
<h3>제안부터 운영까지 한 사람이</h3>
<p>AI로 한 사람이 만들 수 있는 양이 크게 늘었다. 그만큼 한 사람이 책임져야 할 범위도 넓어졌다고 생각한다.</p>
<p>그래서 문제를 찾아 제안하는 일부터 기획, 설계와 개발, 인프라와 배포, 운영까지 한 제품을 처음부터 맡는다. 개발 조직이 없던 첫 회사에서는 유일한 개발자였고, 퇴사할 때 인수인계서를 남겼다.</p>
<p>지금은 5인 팀 신규 SaaS의 PL·PM으로 로드맵을 정하면서 코어와 CRM을 Spring Boot와 jOOQ로 구현하고, 전 직원이 쓰는 사내 ERP와 메신저를 운영한다.</p>
<p><a href="https://kyle-story.vercel.app/about">이력서 전문</a></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-index-dark.svg"><img src="assets/sec-index-light.svg" width="100%" alt="전체 글"></picture>

**(주)바로인터랙티브** <sub>2025.12 ~ 현재</sub>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-01-dark.svg"><img src="assets/tile-01-light.svg" width="100%" alt="01. 신규 SaaS · 랜딩 에디터 + CRM"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/landing-crm">신규 SaaS · 랜딩 에디터 + CRM</a></b><br><sub>모듈러 모놀리스에서 서비스 분리까지</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-02-dark.svg"><img src="assets/tile-02-light.svg" width="100%" alt="02. 사내 ERP"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/internal-erp">사내 ERP</a></b><br><sub>흩어진 업무 16개를 한 시스템으로</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-03-dark.svg"><img src="assets/tile-03-light.svg" width="100%" alt="03. 실시간 메신저"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/internal-messenger">실시간 메신저</a></b><br><sub>세 갈래로 보내고, 사람마다 하나로 받는다</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-04-dark.svg"><img src="assets/tile-04-light.svg" width="100%" alt="04. 통합 로그인"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/internal-sso">통합 로그인</a></b><br><sub>인증 서버 하나, 그 둘레의 앱 여섯</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-05-dark.svg"><img src="assets/tile-05-light.svg" width="100%" alt="05. 모바일 앱과 OTA"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/internal-mobile-app">모바일 앱과 OTA</a></b><br><sub>꾸러미 하나, 버전마다 문 하나</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-06-dark.svg"><img src="assets/tile-06-light.svg" width="100%" alt="06. RAG 사내 AI"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/internal-ai-assistant">RAG 사내 AI</a></b><br><sub>질문 하나, 권한 문 두 개</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-07-dark.svg"><img src="assets/tile-07-light.svg" width="100%" alt="07. 무중단 배포"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/zero-downtime-deploy">무중단 배포</a></b><br><sub>두 칸 중 한 칸으로만</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-08-dark.svg"><img src="assets/tile-08-light.svg" width="100%" alt="08. 멀티테넌트 B2B SaaS"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/car-lease-saas">멀티테넌트 B2B SaaS</a></b><br><sub>건물 하나, 층마다 고객사 칸</sub></p>
</td>
</tr></table>

<br>

**베오 · 굳센** <sub>2025.03 ~ 2025.11</sub>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-09-dark.svg"><img src="assets/tile-09-light.svg" width="100%" alt="09. 셀러 KPI 플랫폼"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/seller-kpi">셀러 KPI 플랫폼</a></b><br><sub>원본이 저장되면 계기판이 다시 돈다</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-10-dark.svg"><img src="assets/tile-10-light.svg" width="100%" alt="10. 데이터 수집 크롬 확장"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/seller-extensions">데이터 수집 크롬 확장</a></b><br><sub>데이터가 지나가는 층에서 줍는다</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-11-dark.svg"><img src="assets/tile-11-light.svg" width="100%" alt="11. 강의·전자책 커머스"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/course-commerce">강의·전자책 커머스</a></b><br><sub>들어온 결제를 서버가 다시 잰다</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-12-dark.svg"><img src="assets/tile-12-light.svg" width="100%" alt="12. 인사 업무 자동화"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/hr-automation">인사 업무 자동화</a></b><br><sub>정보 한 번 넣으면 계약까지</sub></p>
</td>
</tr></table>

<br>

**외주 · 개인 · 교육**

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-13-dark.svg"><img src="assets/tile-13-light.svg" width="100%" alt="13. 세무회계 현"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/hyuntax">세무회계 현</a></b><br><sub>한 DB 위의 두 층, 위는 손님 아래는 직원</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-14-dark.svg"><img src="assets/tile-14-light.svg" width="100%" alt="14. 한양"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/hanyang">한양</a></b><br><sub>경복궁을 걷는 3D 웹</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-15-dark.svg"><img src="assets/tile-15-light.svg" width="100%" alt="15. PlanFlow"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/planflow">PlanFlow</a></b><br><sub>프로젝트 협업 서비스, 출품 뒤 다섯 달 운영</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-16-dark.svg"><img src="assets/tile-16-light.svg" width="100%" alt="16. devrun"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/devrun">devrun</a></b><br><sub>포트 칸에 꽂히는 서비스들</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-17-dark.svg"><img src="assets/tile-17-light.svg" width="100%" alt="17. AI Session"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/ai-session-widget">AI Session</a></b><br><sub>AI 세션이 모이는 작은 창</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-18-dark.svg"><img src="assets/tile-18-light.svg" width="100%" alt="18. kyle-story"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/kyle-story">kyle-story</a></b><br><sub>이 글들이 실린 사이트</sub></p>
</td>
</tr></table>

<table><tr>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-19-dark.svg"><img src="assets/tile-19-light.svg" width="100%" alt="19. OneStack"></picture>
<p><b><a href="https://kyle-story.vercel.app/work/onestack">OneStack</a></b><br><sub>개발자 매칭·협업 플랫폼, 6인 팀 팀장</sub></p>
</td>
<td width="50%" valign="top">
<picture><source media="(prefers-color-scheme: dark)" srcset="assets/tile-20-dark.svg"><img src="assets/tile-20-light.svg" width="100%" alt="작업 글 19편 전체 목록"></picture>
<p><b><a href="https://kyle-story.vercel.app/work">전체 목록 보기</a></b><br><sub>글마다 구조 그림, 고른 것과 버린 것, 사건 기록, 검증이 있습니다</sub></p>
</td>
</tr></table>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-stack-dark.svg"><img src="assets/sec-stack-light.svg" width="100%" alt="쓰는 기술"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/stack-dark.svg"><img src="assets/stack-light.svg" width="100%" alt="쓰는 기술. 서버: Java, Spring Boot 4, Spring Security, JPA, jOOQ, MyBatis, MySQL, Redis, Flyway, WebSocket STOMP. 인증: Keycloak 26, OAuth2, OIDC, PKCE, RBAC. 인프라: AWS EC2 ECS ALB, nginx, Docker, GitHub Actions, Jenkins. 품질: JUnit 5, Testcontainers, ArchUnit, Playwright, Vitest, Trivy. 클라이언트: React, TypeScript, Next.js, Vue 3, Expo, Electron."></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/sec-ads-dark.svg"><img src="assets/sec-ads-light.svg" width="100%" alt="연락"></picture>

<picture><source media="(prefers-color-scheme: dark)" srcset="assets/classified-dark.svg"><img src="assets/classified-light.svg" width="100%" alt="다음 자리. Java · Spring 백엔드를 중심으로 제품 전체를 맡는 자리를 찾고 있습니다."></picture>

[이메일](mailto:rlaxoals9977@gmail.com) · [이력서](https://kyle-story.vercel.app/about) · [작업 글 19편](https://kyle-story.vercel.app/work) · [블로그](https://pids.tistory.com) · [LinkedIn](https://www.linkedin.com/in/taemin-kim-353b20352/)

<sub>숫자는 운영 서버 실측과 배포 기록 기준이며, 근거는 각 글에 있습니다. 그림은 <a href="tools/build.mjs">tools/build.mjs</a>가 글자를 윤곽으로 바꿔 만듭니다.</sub>
