using EgicAssignment.Core.Entities;
using Microsoft.EntityFrameworkCore;

namespace EgicAssignment.Infrastructure.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Car> Cars => Set<Car>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<CatalogItem> CatalogItems => Set<CatalogItem>();
    public DbSet<TraderLocation> TraderLocations => Set<TraderLocation>();
    public DbSet<SavedReport> SavedReports => Set<SavedReport>();
    public DbSet<ReportSchedule> ReportSchedules => Set<ReportSchedule>();
    public DbSet<ReportScheduleRun> ReportScheduleRuns => Set<ReportScheduleRun>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Car>(entity =>
        {
            entity.ToTable("Cars");
            entity.HasKey(c => c.Id);
            entity.Property(c => c.Name)
                .IsRequired()
                .HasMaxLength(150);
            entity.Property(c => c.PlateLetters)
                .IsUnicode()
                .HasMaxLength(30);
            entity.Property(c => c.PlateNumbers)
                .HasMaxLength(20);
            entity.Property(c => c.CreatedAtUtc)
                .HasDefaultValueSql("GETUTCDATE()");

            entity.HasMany(c => c.Products)
                .WithOne(p => p.Car)
                .HasForeignKey(p => p.CarId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Product>(entity =>
        {
            entity.ToTable("Products");
            entity.HasKey(p => p.Id);
            entity.Property(p => p.Name)
                .IsRequired()
                .HasMaxLength(150);
            entity.Property(p => p.Quantity)
                .IsRequired();
            entity.Property(p => p.UnitPrice)
                .HasPrecision(18, 2)
                .IsRequired();
        });

        modelBuilder.Entity<CatalogItem>(entity =>
        {
            entity.ToTable("CatalogItems");
            entity.HasKey(c => c.Id);
            entity.Property(c => c.NameAr)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(150);
            entity.Property(c => c.NameEn)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(150);
            entity.Property(c => c.DefaultQuantity)
                .IsRequired();
            entity.Property(c => c.UnitPrice)
                .HasPrecision(18, 2)
                .IsRequired();
            entity.Property(c => c.CreatedAtUtc)
                .HasDefaultValueSql("GETUTCDATE()");
        });

        modelBuilder.Entity<TraderLocation>(entity =>
        {
            entity.ToTable("TraderLocations");
            entity.HasKey(l => l.Id);
            entity.HasIndex(l => l.SalCode).IsUnique();
            entity.Property(l => l.SalCode).IsRequired();
            entity.Property(l => l.ShopName)
                .IsRequired()
                .IsUnicode()
                .HasMaxLength(200);
            entity.Property(l => l.Latitude).IsRequired();
            entity.Property(l => l.Longitude).IsRequired();
        });

        modelBuilder.Entity<SavedReport>(entity =>
        {
            entity.ToTable("SavedReports");
            entity.HasKey(r => r.Id);
            entity.Property(r => r.Name).IsRequired().IsUnicode().HasMaxLength(200);
            entity.Property(r => r.DataSource).IsRequired().HasMaxLength(100);
            entity.Property(r => r.DefinitionJson).IsRequired().IsUnicode();
            entity.Property(r => r.CreatedAtUtc).HasDefaultValueSql("GETUTCDATE()");
            entity.Property(r => r.UpdatedAtUtc).HasDefaultValueSql("GETUTCDATE()");
        });

        modelBuilder.Entity<ReportSchedule>(entity =>
        {
            entity.ToTable("ReportSchedules");
            entity.HasKey(s => s.Id);
            entity.Property(s => s.ReportName).IsRequired().IsUnicode().HasMaxLength(200);
            entity.Property(s => s.DefinitionJson).IsRequired().IsUnicode();
            entity.Property(s => s.ParameterValuesJson).IsRequired().IsUnicode();
            entity.Property(s => s.FiltersJson).IsRequired().IsUnicode();
            entity.Property(s => s.SortJson).IsUnicode();
            entity.Property(s => s.OutputFormat).IsRequired().HasMaxLength(20);
            entity.Property(s => s.Recipients).IsRequired().HasMaxLength(1000);
            entity.Property(s => s.Subject).IsRequired().IsUnicode().HasMaxLength(300);
            entity.Property(s => s.RunAtLocal).IsRequired().HasMaxLength(40);
            entity.Property(s => s.TimeZone).IsRequired().HasMaxLength(100);
            entity.Property(s => s.Repeat).IsRequired().HasMaxLength(20);
            entity.Property(s => s.Status).IsRequired().HasMaxLength(20);
            entity.Property(s => s.LastError).IsUnicode().HasMaxLength(2000);
            entity.Property(s => s.HangfireJobId).HasMaxLength(150);
            entity.Property(s => s.CreatedAtUtc).HasDefaultValueSql("GETUTCDATE()");

            entity.HasOne(s => s.SavedReport)
                .WithMany(r => r.Schedules)
                .HasForeignKey(s => s.SavedReportId)
                .OnDelete(DeleteBehavior.SetNull);

            entity.HasMany(s => s.Runs)
                .WithOne(r => r.ReportSchedule)
                .HasForeignKey(r => r.ReportScheduleId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<ReportScheduleRun>(entity =>
        {
            entity.ToTable("ReportScheduleRuns");
            entity.HasKey(r => r.Id);
            entity.Property(r => r.TriggerType).IsRequired().HasMaxLength(30);
            entity.Property(r => r.Status).IsRequired().HasMaxLength(20);
            entity.Property(r => r.Recipients).IsRequired().HasMaxLength(1000);
            entity.Property(r => r.OutputFormat).IsRequired().HasMaxLength(20);
            entity.Property(r => r.AttachmentFileName).IsUnicode().HasMaxLength(260);
            entity.Property(r => r.ErrorMessage).IsUnicode().HasMaxLength(2000);
        });
    }
}
