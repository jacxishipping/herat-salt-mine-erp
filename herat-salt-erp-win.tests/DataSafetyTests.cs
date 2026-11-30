using System.Text.Json;
using HeratSaltErp.Models;
using HeratSaltErp.Services;
using Xunit;

namespace HeratSaltErp.Tests;

public sealed class DataSafetyTests
{
    [Fact]
    public void MissingScaleDoesNotGenerateAProductionWeight()
    {
        var reading = new KantaSerialService().CaptureWeight("INVALID-REGRESSION-TEST-PORT");

        Assert.False(reading.Success);
        Assert.Equal(0, reading.WeightKg);
        Assert.StartsWith("FAILED_", reading.Mode);
        Assert.NotEmpty(reading.Error);
    }

    [Fact]
    public void SimulationRequiresExplicitOptInAndIsLabeled()
    {
        var reading = new KantaSerialService().CaptureWeight("INVALID-REGRESSION-TEST-PORT", allowSimulation: true);

        Assert.True(reading.Success);
        Assert.True(reading.WeightKg > 0);
        Assert.StartsWith("SIMULATED_", reading.Mode);
    }

    [Fact]
    public void TicketCacheRoundTripKeepsBuyerAndDestinationSeparate()
    {
        var ticket = new WeighbridgeTicket
        {
            CounterpartyName = "Registered Test Buyer",
            DestinationDetail = "Test warehouse delivery gate"
        };

        var restored = JsonSerializer.Deserialize<WeighbridgeTicket>(JsonSerializer.Serialize(ticket));

        Assert.NotNull(restored);
        Assert.Equal(ticket.CounterpartyName, restored.CounterpartyName);
        Assert.Equal(ticket.DestinationDetail, restored.DestinationDetail);
    }
}
