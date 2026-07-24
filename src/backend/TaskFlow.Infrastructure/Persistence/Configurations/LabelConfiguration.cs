using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using TaskFlow.Domain;

namespace TaskFlow.Infrastructure.Persistence.Configurations;

public sealed class LabelConfiguration : IEntityTypeConfiguration<Label>
{
    public void Configure(EntityTypeBuilder<Label> builder)
    {
        builder.Property(l => l.Name).HasMaxLength(50).IsRequired();
        builder.Property(l => l.NormalizedName).HasMaxLength(50).IsRequired();
        builder.Property(l => l.Color).HasMaxLength(7);
        builder.HasIndex(l => new { l.ProjectId, l.NormalizedName }).IsUnique();
        builder.HasOne(l => l.Project)
            .WithMany()
            .HasForeignKey(l => l.ProjectId)
            .OnDelete(DeleteBehavior.Cascade);
    }
}
