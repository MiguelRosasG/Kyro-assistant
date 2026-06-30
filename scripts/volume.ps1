param(
  [string]$Op = "get",
  [int]$Value = 10
)

# Control del volumen maestro de Windows via Core Audio API (sin dependencias).
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
  int RegisterControlChangeNotify(IntPtr p);
  int UnregisterControlChangeNotify(IntPtr p);
  int GetChannelCount(out uint c);
  int SetMasterVolumeLevel(float l, ref Guid g);
  int SetMasterVolumeLevelScalar(float l, ref Guid g);
  int GetMasterVolumeLevel(out float l);
  int GetMasterVolumeLevelScalar(out float l);
  int SetChannelVolumeLevel(uint i, float l, ref Guid g);
  int SetChannelVolumeLevelScalar(uint i, float l, ref Guid g);
  int GetChannelVolumeLevel(uint i, out float l);
  int GetChannelVolumeLevelScalar(uint i, out float l);
  int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g);
  int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
  int GetVolumeStepInfo(out uint s, out uint c);
  int VolumeStepUp(ref Guid g);
  int VolumeStepDown(ref Guid g);
  int QueryHardwareSupport(out uint h);
  int GetVolumeRange(out float min, out float max, out float inc);
}
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
  int Activate(ref Guid iid, int ctx, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o);
}
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
  int EnumAudioEndpoints(int f, int s, out IntPtr p);
  int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ep);
}
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }

public static class Vol {
  static IAudioEndpointVolume Get() {
    var e = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
    IMMDevice dev; e.GetDefaultAudioEndpoint(0, 1, out dev);
    Guid iid = typeof(IAudioEndpointVolume).GUID;
    object o; dev.Activate(ref iid, 23, IntPtr.Zero, out o);
    return (IAudioEndpointVolume)o;
  }
  public static int GetLevel() { var v = Get(); float l; v.GetMasterVolumeLevelScalar(out l); return (int)Math.Round(l * 100); }
  public static void SetLevel(int pct) {
    if (pct < 0) pct = 0; if (pct > 100) pct = 100;
    var v = Get(); Guid g = Guid.Empty; v.SetMute(false, ref g); v.SetMasterVolumeLevelScalar(pct / 100f, ref g);
  }
  public static void Mute(bool m) { var v = Get(); Guid g = Guid.Empty; v.SetMute(m, ref g); }
}
'@

switch ($Op) {
  "set"    { [Vol]::SetLevel($Value); Write-Output ("Volumen al " + [Vol]::GetLevel() + "%") }
  "up"     { [Vol]::SetLevel([Vol]::GetLevel() + $Value); Write-Output ("Volumen subido al " + [Vol]::GetLevel() + "%") }
  "down"   { [Vol]::SetLevel([Vol]::GetLevel() - $Value); Write-Output ("Volumen bajado al " + [Vol]::GetLevel() + "%") }
  "mute"   { [Vol]::Mute($true); Write-Output "Silenciado" }
  "unmute" { [Vol]::Mute($false); Write-Output ("Sonido activado (" + [Vol]::GetLevel() + "%)") }
  default  { Write-Output ([Vol]::GetLevel()) }
}
