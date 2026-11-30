using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO.Ports;
using System.Linq;
using System.Text.RegularExpressions;

namespace HeratSaltErp.Services;

/// <summary>
/// Configurable native Windows COM-port RS-232 weighbridge (Kanta) reader
/// with explicit opt-in simulation for diagnostics only.
/// </summary>
public sealed class KantaSerialService
{
    private static readonly Regex WeightPattern = new(@"([+-]?\d+(?:\.\d+)?)", RegexOptions.Compiled);

    public readonly record struct KantaReading(bool Success, double WeightKg, string Mode, string ScaleId, string Error);

    public IReadOnlyList<string> GetAvailablePorts()
    {
        try
        {
            var ports = SerialPort.GetPortNames();
            if (ports.Length > 0) return ports.OrderBy(p => p).ToArray();
        }
        catch { /* ignore on restricted systems */ }
        return new[] { "COM1", "COM2", "COM3", "COM4", "COM5", "COM6" };
    }

    public KantaReading CaptureWeight(string comPort = "COM3", int baudRate = 9600, bool allowSimulation = false)
    {
        string error = $"Unable to read a valid weight from {comPort}.";
        try
        {
            using var port = new SerialPort(comPort, baudRate, Parity.None, 8, StopBits.One)
            {
                ReadTimeout = 1500
            };
            port.Open();
            var line = port.ReadLine();
            var match = WeightPattern.Match(line);
            if (match.Success && double.TryParse(match.Groups[1].Value, NumberStyles.Float, CultureInfo.InvariantCulture, out var parsed))
            {
                var weight = Math.Round(parsed);
                if (!double.IsFinite(weight) || weight <= 0) return new(false, 0, $"HARDWARE_{comPort}_{baudRate}", "KANTA-GHR-01", "The scale returned an invalid or non-positive weight.");
                return new(true, weight, $"HARDWARE_{comPort}_{baudRate}", "KANTA-GHR-01", "");
            }
            error = $"The scale returned an invalid weight frame on {comPort}.";
        }
        catch (Exception ex)
        {
            error = $"Scale read failed on {comPort}: {ex.Message}";
        }

        if (allowSimulation)
        {
            var simulated = 37600 + Random.Shared.Next(0, 1850);
            return new(true, simulated, $"SIMULATED_{comPort}_{baudRate}", "KANTA-GHR-01", "");
        }

        return new(false, 0, $"FAILED_{comPort}_{baudRate}", "KANTA-GHR-01", error);
    }
}
