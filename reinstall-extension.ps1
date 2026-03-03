# Antigravity 扩展重新安装脚本
# 此脚本会清理旧的扩展并重新安装

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Antigravity 会话管理器扩展 - 重新安装" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

# 1. 定义路径
$vsixFile = "antigravity-conversation-manager-1.0.0.vsix"
$extensionDir = "$env:USERPROFILE\.antigravity\extensions\antigravity.antigravity-conversation-manager-1.0.0"

# 2. 检查 VSIX 文件是否存在
if (-not (Test-Path $vsixFile)) {
    Write-Host "错误: 找不到 $vsixFile 文件" -ForegroundColor Red
    Write-Host "请先运行: npm run package" -ForegroundColor Yellow
    exit 1
}

Write-Host "[1/4] 检查并清理旧的扩展..." -ForegroundColor Green
if (Test-Path $extensionDir) {
    Write-Host "  找到旧的扩展目录，正在删除..." -ForegroundColor Yellow
    try {
        Remove-Item -Path $extensionDir -Recurse -Force -ErrorAction Stop
        Write-Host "  ✓ 已成功删除旧扩展" -ForegroundColor Green
    } catch {
        Write-Host "  ✗ 删除失败: $_" -ForegroundColor Red
        Write-Host "  提示: 请关闭 Antigravity 后重试" -ForegroundColor Yellow
        exit 1
    }
} else {
    Write-Host "  未找到旧的扩展目录（这是正常的）" -ForegroundColor Gray
}

Write-Host "`n[2/4] 解压 VSIX 包..." -ForegroundColor Green
$tempDir = "vsix-extract-temp"
if (Test-Path $tempDir) {
    Remove-Item -Path $tempDir -Recurse -Force
}

try {
    # 将 VSIX 复制为 ZIP 并解压
    Copy-Item $vsixFile "$vsixFile.zip" -Force
    Expand-Archive -Path "$vsixFile.zip" -DestinationPath $tempDir -Force
    Remove-Item "$vsixFile.zip" -Force
    Write-Host "  ✓ 解压成功" -ForegroundColor Green
} catch {
    Write-Host "  ✗ 解压失败: $_" -ForegroundColor Red
    exit 1
}

Write-Host "`n[3/4] 检查关键文件..." -ForegroundColor Green
$extensionJs = Join-Path $tempDir "extension\out\extension.js"
if (Test-Path $extensionJs) {
    $fileSize = (Get-Item $extensionJs).Length
    Write-Host "  ✓ extension.js 存在 ($fileSize 字节)" -ForegroundColor Green
} else {
    Write-Host "  ✗ 错误: extension.js 不存在！" -ForegroundColor Red
    Write-Host "  VSIX 包可能损坏，请重新运行: npm run package" -ForegroundColor Yellow
    exit 1
}

Write-Host "`n[4/4] 安装扩展..." -ForegroundColor Green
# 确保目标目录存在
$extensionParentDir = Split-Path $extensionDir -Parent
if (-not (Test-Path $extensionParentDir)) {
    New-Item -ItemType Directory -Path $extensionParentDir -Force | Out-Null
}

try {
    # 将解压的内容移动到扩展目录
    Move-Item -Path (Join-Path $tempDir "extension") -Destination $extensionDir -Force
    Write-Host "  ✓ 扩展已安装到: $extensionDir" -ForegroundColor Green
    
    # 清理临时目录
    Remove-Item -Path $tempDir -Recurse -Force -ErrorAction SilentlyContinue
    
    Write-Host "`n========================================" -ForegroundColor Cyan
    Write-Host "✓ 安装完成！" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "`n请重启 Antigravity 以加载扩展" -ForegroundColor Yellow
    
} catch {
    Write-Host "  ✗ 安装失败: $_" -ForegroundColor Red
    exit 1
}
