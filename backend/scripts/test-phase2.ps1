# Runs the whole Phase 2 customer flow against http://localhost:5000
# Usage (server must be running):  powershell -ExecutionPolicy Bypass -File scripts/test-phase2.ps1
$ErrorActionPreference = 'Stop'
$base = 'http://localhost:5000/api'

function Step($m) { Write-Host "`n== $m" -ForegroundColor Cyan }
function Ok($m)   { Write-Host "   OK  $m" -ForegroundColor Green }
function Api($method, $path, $body, $token) {
  $h = @{}
  if ($token) { $h['Authorization'] = "Bearer $token" }
  $p = @{ Method = $method; Uri = "$base$path"; Headers = $h }
  if ($body) { $p.Body = ($body | ConvertTo-Json -Depth 6); $p.ContentType = 'application/json' }
  Invoke-RestMethod @p
}
function Expect-Fail($label, $script) {
  try { & $script; Write-Host "   FAIL $label (should have been rejected)" -ForegroundColor Red }
  catch { Ok "$label was rejected as expected" }
}

Step '1. Register a new customer'
$email = "customer$(Get-Random)@test.local"
$reg = Api POST '/auth/register' @{ name = 'Test Customer'; email = $email; password = 'Test12345'; phone = '012345678' }
$token = $reg.token
Ok "registered $email"

Step '2. List loan products'
$products = (Api GET '/products').data
$product = $products | Where-Object { $_.code -eq 'PL' } | Select-Object -First 1
Ok "$($products.Count) products, using '$($product.name)' (requires: $($product.requiredDocuments -join ', '))"

Step '3. Update profile'
$null = Api PUT '/customers/profile' @{
  dateOfBirth = '1995-05-20'; gender = 'male'; maritalStatus = 'single'; nationalId = 'ID123456789'
  address = @{ street = '12 Main St'; city = 'Phnom Penh'; province = 'Phnom Penh' }
  employment = @{ status = 'employed'; employer = 'ABC Co'; position = 'Engineer'; yearsEmployed = 3; monthlyIncome = 1200 }
  monthlyExpenses = 400; existingDebts = 0
} $token
Ok 'profile saved'

Step '4. Create a draft (and test validation)'
Expect-Fail 'amount above product maximum' { Api POST '/applications' @{ productId = $product._id; requestedAmount = 999999; termMonths = 24 } $token }
$app = (Api POST '/applications' @{ productId = $product._id; requestedAmount = 5000; termMonths = 24; purpose = 'Home renovation' } $token).data
Ok "draft created, status = $($app.status)"

Step '5. Submit without documents must fail'
Expect-Fail 'submit with missing documents' { Api POST "/applications/$($app._id)/submit" $null $token }

Step '6. Upload documents (and test file validation)'
$pdf = Join-Path $env:TEMP 'test-doc.pdf'
[IO.File]::WriteAllText($pdf, "%PDF-1.4`n1 0 obj<<>>endobj`ntrailer<<>>`n%%EOF")
$bad = Join-Path $env:TEMP 'test-bad.exe'
[IO.File]::WriteAllText($bad, 'not allowed')
$r = curl.exe -s -X POST "$base/applications/$($app._id)/documents" -H "Authorization: Bearer $token" -F "type=other" -F "file=@$bad"
if ($r -match '"success":false') { Ok '.exe upload rejected' } else { Write-Host "   FAIL .exe accepted: $r" -ForegroundColor Red }
foreach ($t in $product.requiredDocuments) {
  $r = curl.exe -s -X POST "$base/applications/$($app._id)/documents" -H "Authorization: Bearer $token" -F "type=$t" -F "file=@$pdf;type=application/pdf"
  if ($r -match '"success":true') { Ok "uploaded $t" } else { throw "Upload failed for ${t}: $r" }
}

Step '7. Submit the application'
$sub = (Api POST "/applications/$($app._id)/submit" $null $token).data
Ok "number = $($sub.applicationNumber), status = $($sub.status)"
if ($sub.status -eq 'UNDER_REVIEW') { Ok 'auto-assigned to a loan officer' } else { Write-Host '   NOTE no officer available, status stays SUBMITTED' -ForegroundColor Yellow }

Step '8. Editing after submit must fail'
Expect-Fail 'editing a submitted application' { Api PUT "/applications/$($app._id)" @{ requestedAmount = 6000 } $token }

Step '9. List, summary and notifications'
$list = Api GET '/applications?status=UNDER_REVIEW&sort=-createdAt' $null $token
Ok "list returned $($list.data.Count) item(s), total $($list.meta.total)"
$sum = (Api GET '/applications/summary' $null $token).data
Ok "summary total = $($sum.total)"
$n = Api GET '/notifications' $null $token
Ok "notifications: $($n.data.Count) (unread $($n.meta.unread))"
$null = Api PATCH '/notifications/read-all' $null $token
Ok 'marked all read'

Step '10. Another customer must NOT see this application'
$reg2 = Api POST '/auth/register' @{ name = 'Other'; email = "other$(Get-Random)@test.local"; password = 'Test12345' }
Expect-Fail "other customer reading someone else's application" { Api GET "/applications/$($app._id)" $null $reg2.token }

Write-Host "`nAll Phase 2 checks finished." -ForegroundColor Green
