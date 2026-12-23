param(
    [Parameter(Mandatory=$true)][string]$UnsignedBundle,
    [string]$SignedBundle = (Join-Path (Get-Location) "habari-release-signed.aab"),
    [string]$Keystore = (Join-Path $HOME ".habari-signing/habari-upload.p12")
)
$ErrorActionPreference = "Stop"
if (!(Get-Command keytool -ErrorAction SilentlyContinue) -or !(Get-Command jarsigner -ErrorAction SilentlyContinue)) {
    throw "Install a JDK (17 or newer) and add its bin directory to PATH before signing."
}
if (!(Test-Path -LiteralPath $UnsignedBundle -PathType Leaf)) { throw "Unsigned AAB not found." }
if (Test-Path -LiteralPath $SignedBundle) { throw "Output already exists; select a new filename." }
if (!(Test-Path -LiteralPath $Keystore)) {
    $confirm = Read-Host "Create a NEW private production upload key on this computer? Type CREATE"
    if ($confirm -cne "CREATE") { throw "Cancelled. No key created." }
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $Keystore) | Out-Null
    & keytool -genkeypair -v -keystore $Keystore -storetype PKCS12 -alias habari-upload -keyalg RSA -keysize 2048 -validity 10000
    if ($LASTEXITCODE -ne 0) { throw "Key generation failed." }
}
# keytool and jarsigner prompt privately for the password. Never put it in a command or repository.
& jarsigner -keystore $Keystore -storetype PKCS12 -sigalg SHA256withRSA -digestalg SHA-256 -signedjar $SignedBundle $UnsignedBundle habari-upload
if ($LASTEXITCODE -ne 0) { throw "Signing failed." }
& jarsigner -verify -verbose -certs $SignedBundle
if ($LASTEXITCODE -ne 0) { throw "Signature verification failed." }
Write-Host "Signed bundle: $SignedBundle"
Write-Host "Keep the upload keystore and password backed up privately. Never upload the keystore to GitHub or chat."
